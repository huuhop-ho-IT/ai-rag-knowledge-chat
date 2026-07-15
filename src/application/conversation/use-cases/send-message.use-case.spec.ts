import { SendMessageUseCase, BudgetExceededError } from './send-message.use-case';
import { RateLimiterService, RateLimitExceededError } from '../../../infrastructure/redis/rate-limiter.service';
import { ResponseCacheService } from '../../../infrastructure/redis/response-cache.service';
import { AnalyticsService } from '../../../infrastructure/analytics/analytics.service';

function buildConfigService(overrides: Partial<Record<string, any>> = {}) {
  const values: Record<string, any> = {
    budget: { dailyTokens: 50_000, dailyCostUsd: 2, pricePer1kTokensUsd: 0.00015 },
    rag: { topK: 4, chunkSize: 800, chunkOverlap: 100, historyWindow: 6 },
    ...overrides,
  };
  return { get: (key: string) => values[key] } as any;
}

describe('SendMessageUseCase', () => {
  const conversationRepository = { appendMessage: jest.fn(), findById: jest.fn(), create: jest.fn() };
  const chunkRepository = { findSimilar: jest.fn(), insertMany: jest.fn() };
  const tokenUsageRepository = { getTodayUsage: jest.fn(), incrementUsage: jest.fn() };
  const embeddingProvider = { dimensions: 1536, embed: jest.fn(), embedBatch: jest.fn() };
  const llmProvider = { streamChatCompletion: jest.fn() };
  const rateLimiter = { checkAndConsume: jest.fn() } as unknown as RateLimiterService;
  const responseCache = {
    getCachedAnswer: jest.fn(),
    setCachedAnswer: jest.fn(),
    getCachedEmbedding: jest.fn(),
    setCachedEmbedding: jest.fn(),
  } as unknown as ResponseCacheService;
  const analyticsService = {
    recordMessageAnswered: jest.fn(),
    recordConversationCreated: jest.fn(),
    getSummary: jest.fn(),
  } as unknown as AnalyticsService;

  function buildUseCase(configOverrides: Partial<Record<string, any>> = {}) {
    return new SendMessageUseCase(
      conversationRepository as any,
      chunkRepository as any,
      tokenUsageRepository as any,
      embeddingProvider as any,
      llmProvider as any,
      rateLimiter,
      responseCache,
      analyticsService,
      buildConfigService(configOverrides),
    );
  }

  beforeEach(() => {
    jest.resetAllMocks();
    (rateLimiter.checkAndConsume as jest.Mock).mockResolvedValue(undefined);
    tokenUsageRepository.getTodayUsage.mockResolvedValue({ tokensUsed: 0, costUsd: 0 });
    conversationRepository.findById.mockResolvedValue({ recentHistory: () => [] });
    (responseCache.getCachedAnswer as jest.Mock).mockResolvedValue(null);
    (responseCache.getCachedEmbedding as jest.Mock).mockResolvedValue(null);
    embeddingProvider.embed.mockResolvedValue(new Array(1536).fill(0));
    chunkRepository.findSimilar.mockResolvedValue([]);
    llmProvider.streamChatCompletion.mockImplementation(async (_messages: any, onToken: (t: string) => void) => {
      onToken('hello ');
      onToken('world');
      return { content: 'hello world', promptTokens: 10, completionTokens: 5 };
    });
  });

  it('rejects before touching the LLM when the rate limit is exceeded', async () => {
    (rateLimiter.checkAndConsume as jest.Mock).mockRejectedValue(new RateLimitExceededError(30));
    const useCase = buildUseCase();

    await expect(
      useCase.execute({ conversationId: 'c1', userId: 'u1', content: 'hi' }, jest.fn()),
    ).rejects.toBeInstanceOf(RateLimitExceededError);

    expect(llmProvider.streamChatCompletion).not.toHaveBeenCalled();
  });

  it('rejects before spending tokens when the daily budget is already exhausted', async () => {
    tokenUsageRepository.getTodayUsage.mockResolvedValue({ tokensUsed: 49_990, costUsd: 0 });
    const useCase = buildUseCase();

    await expect(
      useCase.execute({ conversationId: 'c1', userId: 'u1', content: 'hi' }, jest.fn()),
    ).rejects.toBeInstanceOf(BudgetExceededError);

    expect(llmProvider.streamChatCompletion).not.toHaveBeenCalled();
  });

  it('short-circuits on a cache hit without calling the LLM or embedding provider', async () => {
    (responseCache.getCachedAnswer as jest.Mock).mockResolvedValue({ content: 'cached answer', tokensUsed: 0 });
    const useCase = buildUseCase();
    const onToken = jest.fn();

    const result = await useCase.execute({ conversationId: 'c1', userId: 'u1', content: 'hi' }, onToken);

    expect(result.cacheHit).toBe(true);
    expect(result.content).toBe('cached answer');
    expect(onToken).toHaveBeenCalledWith('cached answer');
    expect(llmProvider.streamChatCompletion).not.toHaveBeenCalled();
    expect(embeddingProvider.embed).not.toHaveBeenCalled();
  });

  it('runs the full RAG pipeline, streams tokens, and persists + records analytics on a cache miss', async () => {
    chunkRepository.findSimilar.mockResolvedValue([
      { chunk: { id: 'chunk-1', content: 'Refunds are processed within 5 days.' }, distance: 0.1 },
    ]);
    const useCase = buildUseCase();
    const streamedTokens: string[] = [];

    const result = await useCase.execute(
      { conversationId: 'c1', userId: 'u1', content: 'what is your refund policy?' },
      (token) => streamedTokens.push(token),
    );

    expect(streamedTokens.join('')).toBe('hello world');
    expect(result.content).toBe('hello world');
    expect(result.tokensUsed).toBe(15);
    expect(result.retrievedChunkIds).toEqual(['chunk-1']);
    expect(result.cacheHit).toBe(false);

    expect(conversationRepository.appendMessage).toHaveBeenCalledTimes(2);
    expect(tokenUsageRepository.incrementUsage).toHaveBeenCalledWith('u1', 15, expect.any(Number));
    expect(analyticsService.recordMessageAnswered).toHaveBeenCalledWith(
      expect.objectContaining({ tokensUsed: 15, cacheHit: false }),
    );

    const promptSentToLlm = llmProvider.streamChatCompletion.mock.calls[0][0];
    expect(promptSentToLlm[0].content).toContain('Refunds are processed within 5 days.');
  });
});
