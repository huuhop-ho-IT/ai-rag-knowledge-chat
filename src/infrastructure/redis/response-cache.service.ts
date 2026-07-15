import { createHash } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';
import { AppConfig } from '../../config/configuration';

function hashKey(prefix: string, text: string): string {
  return `${prefix}:${createHash('sha256').update(text.trim().toLowerCase()).digest('hex')}`;
}

/**
 * Two independent caches backed by the same Redis instance:
 *  - embeddings: avoids paying for/recomputing a vector for identical text
 *  - answers: avoids re-running the whole RAG + LLM pipeline for a question
 *             that was already answered recently (common for FAQ-style bots)
 */
@Injectable()
export class ResponseCacheService {
  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly configService: ConfigService<AppConfig, true>,
  ) {}

  async getCachedEmbedding(text: string): Promise<number[] | null> {
    const raw = await this.redis.get(hashKey('emb', text));
    return raw ? (JSON.parse(raw) as number[]) : null;
  }

  async setCachedEmbedding(text: string, embedding: number[]): Promise<void> {
    const ttl = this.configService.get('cache', { infer: true }).responseTtlSeconds;
    await this.redis.set(hashKey('emb', text), JSON.stringify(embedding), 'EX', ttl * 4);
  }

  async getCachedAnswer(question: string): Promise<{ content: string; tokensUsed: number } | null> {
    const raw = await this.redis.get(hashKey('answer', question));
    return raw ? JSON.parse(raw) : null;
  }

  async setCachedAnswer(question: string, content: string, tokensUsed: number): Promise<void> {
    const ttl = this.configService.get('cache', { infer: true }).responseTtlSeconds;
    await this.redis.set(hashKey('answer', question), JSON.stringify({ content, tokensUsed }), 'EX', ttl);
  }
}
