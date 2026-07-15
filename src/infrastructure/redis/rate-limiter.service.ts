import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';
import { AppConfig } from '../../config/configuration';

export class RateLimitExceededError extends Error {
  constructor(public readonly retryAfterSeconds: number) {
    super(`Rate limit exceeded, retry after ${retryAfterSeconds}s`);
  }
}

/**
 * Fixed-window request-per-minute limiter, independent from the token/cost
 * budget below — this protects against request *flooding* (e.g. a buggy
 * client retry loop), while TokenBudgetService protects against *spend*.
 */
@Injectable()
export class RateLimiterService {
  private readonly logger = new Logger(RateLimiterService.name);

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly configService: ConfigService<AppConfig, true>,
  ) {}

  async checkAndConsume(userId: string): Promise<void> {
    const { perMinute } = this.configService.get('rateLimit', { infer: true });
    const windowBucket = Math.floor(Date.now() / 60_000);
    const key = `ratelimit:${userId}:${windowBucket}`;

    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, 60);
    }

    if (count > perMinute) {
      const ttl = await this.redis.ttl(key);
      this.logger.warn(`Rate limit exceeded for user=${userId} (${count}/${perMinute} req/min)`);
      throw new RateLimitExceededError(ttl > 0 ? ttl : 60);
    }
  }
}
