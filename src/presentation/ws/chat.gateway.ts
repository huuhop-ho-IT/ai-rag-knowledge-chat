import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Socket } from 'socket.io';
import { SendMessageUseCase, BudgetExceededError } from '../../application/conversation/use-cases/send-message.use-case';
import { GetConversationUseCase } from '../../application/conversation/use-cases/get-conversation.use-case';
import { RateLimitExceededError } from '../../infrastructure/redis/rate-limiter.service';

interface SendMessagePayload {
  conversationId: string;
  content: string;
}

/**
 * Real-time chat namespace — mirrors the OpenAI streaming UX: the client
 * gets `token` events as the LLM (or mock provider) generates the answer,
 * followed by a single `done` event with the final message + usage metadata.
 */
@WebSocketGateway({ namespace: '/chat', cors: { origin: '*' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly sendMessageUseCase: SendMessageUseCase,
    private readonly getConversationUseCase: GetConversationUseCase,
  ) {}

  handleConnection(client: Socket): void {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('sendMessage')
  async handleSendMessage(@ConnectedSocket() client: Socket, @MessageBody() payload: SendMessagePayload) {
    const { conversationId, content } = payload;
    if (!conversationId || !content?.trim()) {
      client.emit('error', { message: 'conversationId and content are required' });
      return;
    }

    try {
      const conversation = await this.getConversationUseCase.execute(conversationId);

      const result = await this.sendMessageUseCase.execute(
        { conversationId, userId: conversation.userId, content },
        (token) => client.emit('token', { conversationId, token }),
      );

      client.emit('done', {
        conversationId,
        content: result.content,
        tokensUsed: result.tokensUsed,
        costUsd: result.costUsd,
        latencyMs: result.latencyMs,
        cacheHit: result.cacheHit,
        retrievedChunkIds: result.retrievedChunkIds,
      });
    } catch (err) {
      if (err instanceof RateLimitExceededError) {
        client.emit('error', { code: 'RATE_LIMIT_EXCEEDED', message: err.message, retryAfterSeconds: err.retryAfterSeconds });
        return;
      }
      if (err instanceof BudgetExceededError) {
        client.emit('error', {
          code: 'BUDGET_EXCEEDED',
          message: err.message,
          tokensRemaining: err.snapshot.tokensRemaining,
          costRemainingUsd: err.snapshot.costRemainingUsd,
        });
        return;
      }
      this.logger.error(`sendMessage failed: ${(err as Error).message}`);
      client.emit('error', { code: 'INTERNAL_ERROR', message: 'Something went wrong processing your message' });
    }
  }
}
