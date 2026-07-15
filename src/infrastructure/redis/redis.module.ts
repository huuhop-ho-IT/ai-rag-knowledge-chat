import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.constants';
import { RateLimiterService } from './rate-limiter.service';
import { ResponseCacheService } from './response-cache.service';
import { AppConfig } from '../../config/configuration';

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      useFactory: (configService: ConfigService<AppConfig, true>) => {
        const redisConfig = configService.get('redis', { infer: true });
        return new Redis({
          host: redisConfig.host,
          port: redisConfig.port,
          password: redisConfig.password,
          maxRetriesPerRequest: null,
        });
      },
      inject: [ConfigService],
    },
    RateLimiterService,
    ResponseCacheService,
  ],
  exports: [REDIS_CLIENT, RateLimiterService, ResponseCacheService],
})
export class RedisModule {}
