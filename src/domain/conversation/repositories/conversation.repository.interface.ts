import { Conversation, Message, MessageRole } from '../entities/conversation.entity';

export interface ICreateMessageInput {
  conversationId: string;
  role: MessageRole;
  content: string;
  tokensUsed: number;
  retrievedChunkIds: string[];
  latencyMs: number | null;
}

export interface IConversationRepository {
  create(userId: string, channel: string): Promise<Conversation>;
  findById(id: string): Promise<Conversation | null>;
  appendMessage(input: ICreateMessageInput): Promise<Message>;
}

export interface ITokenUsageRepository {
  getTodayUsage(userId: string): Promise<{ tokensUsed: number; costUsd: number }>;
  incrementUsage(userId: string, tokens: number, costUsd: number): Promise<void>;
}
