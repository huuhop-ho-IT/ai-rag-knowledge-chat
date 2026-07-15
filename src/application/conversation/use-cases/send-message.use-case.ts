import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  IConversationRepository,
  ITokenUsageRepository,
} from '../../../domain/conversation/repositories/conversation.repository.interface';
import { IDocumentChunkRepository } from '../../../domain/document/repositories/document.repository.interface';
import {
  CONVERSATION_REPOSITORY,
  DOCUMENT_CHUNK_REPOSITORY,
  TOKEN_USAGE_REPOSITORY,
} from '../../ports/repository.tokens';
import { EMBEDDING_PROVIDER, IEmbeddingProvider } from '../../ports/embedding-provider.port';
import { LLM_PROVIDER, ChatMessage, ILlmProvider } from '../../ports/llm-provider.port';
import { RateLimiterService } from '../../../infrastructure/redis/rate-limiter.service';
import { ResponseCacheService } from '../../../infrastructure/redis/response-cache.service';
import { AnalyticsService } from '../../../infrastructure/analytics/analytics.service';
import { TokenUsageSnapshot } from '../../../domain/shared/value-objects/token-usage.vo';
import { estimateCostUsd, estimatePromptTokens, ASSUMED_COMPLETION_TOKENS } from '../../../infrastructure/llm/token-estimator';
import { AppConfig } from '../../../config/configuration';

export class BudgetExceededError extends Error {
  constructor(public readonly snapshot: TokenUsageSnapshot) {
    super('Daily token/cost budget exceeded for this user');
  }
}

export interface SendMessageInput {
  conversationId: string;
  userId: string;
  content: string;
}

export interface SendMessageResult {
  content: string;
  tokensUsed: number;
  costUsd: number;
  latencyMs: number;
  cacheHit: boolean;
  retrievedChunkIds: string[];
}

const SYSTEM_PROMPT = `You are a helpful customer support assistant. Answer using ONLY the context below when it is relevant. If the context doesn't help, say so honestly instead of making things up.

Context:
{context}`;

@Injectable()
export class SendMessageUseCase {
  private readonly logger = new Logger(SendMessageUseCase.name);

  constructor(
    @Inject(CONVERSATION_REPOSITORY) private readonly conversationRepository: IConversationRepository,
    @Inject(DOCUMENT_CHUNK_REPOSITORY) private readonly chunkRepository: IDocumentChunkRepository,
    @Inject(TOKEN_USAGE_REPOSITORY) private readonly tokenUsageRepository: ITokenUsageRepository,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddingProvider: IEmbeddingProvider,
    @Inject(LLM_PROVIDER) private readonly llmProvider: ILlmProvider,
    private readonly rateLimiter: RateLimiterService,
    private readonly responseCache: ResponseCacheService,
    private readonly analyticsService: AnalyticsService,
    private readonly configService: ConfigService<AppConfig, true>,
  ) {}

  async execute(input: SendMessageInput, onToken: (token: string) => void): Promise<SendMessageResult> {
    const startedAt = Date.now();
    const { conversationId, userId, content } = input;
    const budget = this.configService.get('budget', { infer: true });
    const rag = this.configService.get('rag', { infer: true });

    // 1) Flood protection — independent from spend control.
    await this.rateLimiter.checkAndConsume(userId);

    // 2) Pre-flight cost control: reject BEFORE we spend a single token if the
    //    user is already over budget, or a conservative estimate says this
    //    request would push them over.
    const usage = await this.tokenUsageRepository.getTodayUsage(userId);
    const snapshot = new TokenUsageSnapshot(userId, usage.tokensUsed, usage.costUsd, budget.dailyTokens, budget.dailyCostUsd);
    const estimatedPromptTokens = estimatePromptTokens(content) + ASSUMED_COMPLETION_TOKENS;
    const estimatedCost = estimateCostUsd(estimatedPromptTokens, budget.pricePer1kTokensUsd);
    if (snapshot.wouldExceed(estimatedPromptTokens, estimatedCost)) {
      throw new BudgetExceededError(snapshot);
    }

    await this.conversationRepository.appendMessage({
      conversationId,
      role: 'user',
      content,
      tokensUsed: 0,
      retrievedChunkIds: [],
      latencyMs: null,
    });

    // 3) Cache short-circuit — common for FAQ-style questions.
    const cached = await this.responseCache.getCachedAnswer(content);
    if (cached) {
      onToken(cached.content);
      const latencyMs = Date.now() - startedAt;
      await this.persistAndRecord(conversationId, cached.content, 0, [], latencyMs, true);
      return { content: cached.content, tokensUsed: 0, costUsd: 0, latencyMs, cacheHit: true, retrievedChunkIds: [] };
    }

    // 4) Retrieval — embed the query (cache-checked) then pgvector similarity search.
    let queryEmbedding = await this.responseCache.getCachedEmbedding(content);
    if (!queryEmbedding) {
      queryEmbedding = await this.embeddingProvider.embed(content);
      await this.responseCache.setCachedEmbedding(content, queryEmbedding);
    }

    const similarChunks = await this.chunkRepository.findSimilar(queryEmbedding, rag.topK);
    const context = similarChunks.map((r) => r.chunk.content).join('\n---\n');
    const retrievedChunkIds = similarChunks.map((r) => r.chunk.id);

    // 5) Build the augmented prompt: system + retrieved context + short history + new question.
    const conversation = await this.conversationRepository.findById(conversationId);
    const history: ChatMessage[] = (conversation?.recentHistory(rag.historyWindow) ?? [])
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role, content: m.content }));

    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT.replace('{context}', context || '(no relevant documents found)') },
      ...history,
      { role: 'user', content },
    ];

    // 6) Generate — streamed token-by-token to the caller (WebSocket gateway).
    const result = await this.llmProvider.streamChatCompletion(messages, onToken);
    const totalTokens = result.promptTokens + result.completionTokens;
    const costUsd = estimateCostUsd(totalTokens, budget.pricePer1kTokensUsd);
    const latencyMs = Date.now() - startedAt;

    await this.responseCache.setCachedAnswer(content, result.content, totalTokens);
    await this.tokenUsageRepository.incrementUsage(userId, totalTokens, costUsd);
    await this.persistAndRecord(conversationId, result.content, totalTokens, retrievedChunkIds, latencyMs, false);

    this.logger.log(
      `conversation=${conversationId} tokens=${totalTokens} cost=$${costUsd.toFixed(6)} latency=${latencyMs}ms chunks=${retrievedChunkIds.length}`,
    );

    return { content: result.content, tokensUsed: totalTokens, costUsd, latencyMs, cacheHit: false, retrievedChunkIds };
  }

  private async persistAndRecord(
    conversationId: string,
    content: string,
    tokensUsed: number,
    retrievedChunkIds: string[],
    latencyMs: number,
    cacheHit: boolean,
  ): Promise<void> {
    await this.conversationRepository.appendMessage({
      conversationId,
      role: 'assistant',
      content,
      tokensUsed,
      retrievedChunkIds,
      latencyMs,
    });

    await this.analyticsService.recordMessageAnswered({ tokensUsed, latencyMs, cacheHit });
  }
}
