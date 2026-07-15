import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../postgres.constants';
import {
  IConversationRepository,
  ICreateMessageInput,
} from '../../../domain/conversation/repositories/conversation.repository.interface';
import { Conversation, Message } from '../../../domain/conversation/entities/conversation.entity';

@Injectable()
export class ConversationPostgresRepository implements IConversationRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async create(userId: string, channel: string): Promise<Conversation> {
    const result = await this.pool.query(
      `INSERT INTO conversations (user_id, channel) VALUES ($1, $2) RETURNING id, user_id, channel, created_at`,
      [userId, channel],
    );
    const row = result.rows[0];
    return new Conversation(row.id, row.user_id, row.channel, row.created_at, []);
  }

  async findById(id: string): Promise<Conversation | null> {
    const conversationResult = await this.pool.query(
      `SELECT id, user_id, channel, created_at FROM conversations WHERE id = $1`,
      [id],
    );
    if (!conversationResult.rows[0]) return null;
    const row = conversationResult.rows[0];

    const messagesResult = await this.pool.query(
      `SELECT id, conversation_id, role, content, tokens_used, retrieved_chunk_ids, latency_ms, created_at
       FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC`,
      [id],
    );

    const messages = messagesResult.rows.map(
      (m) =>
        new Message(
          m.id,
          m.conversation_id,
          m.role,
          m.content,
          m.tokens_used,
          m.retrieved_chunk_ids ?? [],
          m.latency_ms,
          m.created_at,
        ),
    );

    return new Conversation(row.id, row.user_id, row.channel, row.created_at, messages);
  }

  async appendMessage(input: ICreateMessageInput): Promise<Message> {
    const result = await this.pool.query(
      `INSERT INTO messages (conversation_id, role, content, tokens_used, retrieved_chunk_ids, latency_ms)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, conversation_id, role, content, tokens_used, retrieved_chunk_ids, latency_ms, created_at`,
      [input.conversationId, input.role, input.content, input.tokensUsed, input.retrievedChunkIds, input.latencyMs],
    );
    const row = result.rows[0];
    return new Message(
      row.id,
      row.conversation_id,
      row.role,
      row.content,
      row.tokens_used,
      row.retrieved_chunk_ids ?? [],
      row.latency_ms,
      row.created_at,
    );
  }
}
