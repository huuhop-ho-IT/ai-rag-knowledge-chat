import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { CreateConversationUseCase } from '../../application/conversation/use-cases/create-conversation.use-case';
import { GetConversationUseCase } from '../../application/conversation/use-cases/get-conversation.use-case';
import { SendMessageUseCase } from '../../application/conversation/use-cases/send-message.use-case';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { SendMessageDto } from './dto/send-message.dto';

@ApiTags('conversations')
@Controller('conversations')
export class ConversationsController {
  constructor(
    private readonly createConversationUseCase: CreateConversationUseCase,
    private readonly getConversationUseCase: GetConversationUseCase,
    private readonly sendMessageUseCase: SendMessageUseCase,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Create a new conversation',
    description:
      'Opens a new conversation session for a user. The `userId` is used for per-user rate limiting and daily token/cost budget tracking. Use the returned `id` in subsequent message calls.',
  })
  @ApiCreatedResponse({
    description: 'Conversation created',
    schema: {
      example: {
        id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        userId: 'user-42',
        channel: 'rest',
        createdAt: '2026-07-15T03:09:00.000Z',
        messages: [],
      },
    },
  })
  async create(@Body() dto: CreateConversationDto) {
    return this.createConversationUseCase.execute(dto.userId, dto.channel ?? 'rest');
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get a conversation with its full message history',
  })
  @ApiParam({ name: 'id', description: 'Conversation UUID', example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  @ApiOkResponse({
    description: 'Conversation with messages',
    schema: {
      example: {
        id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        userId: 'user-42',
        channel: 'rest',
        createdAt: '2026-07-15T03:09:00.000Z',
        messages: [
          { id: '...', role: 'user', content: 'How do I get a refund?', tokensUsed: 0, createdAt: '...' },
          {
            id: '...',
            role: 'assistant',
            content: 'You can request a refund within 30 days...',
            tokensUsed: 259,
            latencyMs: 420,
            retrievedChunkIds: ['831428c1-...'],
            createdAt: '...',
          },
        ],
      },
    },
  })
  @ApiNotFoundResponse({ description: 'Conversation not found' })
  async get(@Param('id') id: string) {
    return this.getConversationUseCase.execute(id);
  }

  @Post(':id/messages')
  @ApiOperation({
    summary: 'Send a message (REST — synchronous)',
    description:
      'Runs the full RAG pipeline synchronously and returns the complete answer. Pipeline: rate-limit check → token budget pre-flight → cache lookup → embed query → pgvector similarity search → build augmented prompt (system + context + history + question) → LLM completion (streamed internally, buffered for REST) → persist → analytics. For real token-by-token streaming, connect to the `/chat` WebSocket namespace instead.',
  })
  @ApiParam({ name: 'id', description: 'Conversation UUID', example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  @ApiOkResponse({
    description: 'Assistant reply with metadata',
    schema: {
      example: {
        content: 'You can request a full refund within 30 days of purchase by emailing support@example.com.',
        tokensUsed: 259,
        costUsd: 0.0000389,
        latencyMs: 420,
        cacheHit: false,
        retrievedChunkIds: ['831428c1-0612-4975-b031-9a981249268e'],
      },
    },
  })
  @ApiNotFoundResponse({ description: 'Conversation not found' })
  @ApiTooManyRequestsResponse({
    description:
      '429 RATE_LIMIT_EXCEEDED — too many requests per minute, or 429 BUDGET_EXCEEDED — daily token/cost budget exhausted for this user',
  })
  async sendMessage(@Param('id') id: string, @Body() dto: SendMessageDto) {
    const conversation = await this.getConversationUseCase.execute(id);
    let buffered = '';
    const result = await this.sendMessageUseCase.execute(
      { conversationId: id, userId: conversation.userId, content: dto.content },
      (token) => {
        buffered += token;
      },
    );
    return { ...result, content: result.content || buffered };
  }
}
