import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants';

const PREFIX = 'analytics';

export interface AnalyticsSummary {
  totalConversations: number;
  totalMessages: number;
  totalTokensUsed: number;
  averageLatencyMs: number;
  cacheHitRate: number;
  messagesToday: number;
}

export interface MessageAnsweredEvent {
  tokensUsed: number;
  latencyMs: number;
  cacheHit: boolean;
}

/**
 * Writes analytics counters directly to Redis — no message broker needed.
 * Keeps the project focused on AI-specific patterns (RAG, BullMQ embedding
 * pipeline, token budgeting, WebSocket streaming) instead of Kafka ops.
 */
@Injectable()
export class AnalyticsService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async recordConversationCreated(): Promise<void> {
    await this.redis.incr(`${PREFIX}:conversations:total`);
  }

  async recordMessageAnswered(event: MessageAnsweredEvent): Promise<void> {
    const today = new Date().toISOString().slice(0, 10);
    const pipeline = this.redis.pipeline();
    pipeline.incr(`${PREFIX}:messages:total`);
    pipeline.incr(`${PREFIX}:messages:${today}`);
    pipeline.incrby(`${PREFIX}:tokens:total`, event.tokensUsed);
    pipeline.incrby(`${PREFIX}:latency:sum_ms`, event.latencyMs);
    pipeline.incr(`${PREFIX}:latency:count`);
    if (event.cacheHit) {
      pipeline.incr(`${PREFIX}:cache_hits:total`);
    }
    await pipeline.exec();
  }

  async getSummary(): Promise<AnalyticsSummary> {
    const today = new Date().toISOString().slice(0, 10);
    const [totalConversations, totalMessages, totalTokensUsed, latencySum, latencyCount, cacheHits, messagesToday] =
      await Promise.all([
        this.redis.get(`${PREFIX}:conversations:total`),
        this.redis.get(`${PREFIX}:messages:total`),
        this.redis.get(`${PREFIX}:tokens:total`),
        this.redis.get(`${PREFIX}:latency:sum_ms`),
        this.redis.get(`${PREFIX}:latency:count`),
        this.redis.get(`${PREFIX}:cache_hits:total`),
        this.redis.get(`${PREFIX}:messages:${today}`),
      ]);

    const totalMessagesNum = parseInt(totalMessages ?? '0', 10);
    const latencyCountNum = parseInt(latencyCount ?? '0', 10);

    return {
      totalConversations: parseInt(totalConversations ?? '0', 10),
      totalMessages: totalMessagesNum,
      totalTokensUsed: parseInt(totalTokensUsed ?? '0', 10),
      averageLatencyMs: latencyCountNum > 0 ? Math.round(parseInt(latencySum ?? '0', 10) / latencyCountNum) : 0,
      cacheHitRate: totalMessagesNum > 0 ? parseInt(cacheHits ?? '0', 10) / totalMessagesNum : 0,
      messagesToday: parseInt(messagesToday ?? '0', 10),
    };
  }
}
