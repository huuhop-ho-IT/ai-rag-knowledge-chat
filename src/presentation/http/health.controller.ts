import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { PG_POOL } from '../../infrastructure/postgres/postgres.constants';
import { REDIS_CLIENT } from '../../infrastructure/redis/redis.constants';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Liveness probe',
    description: 'Always returns 200 as long as the process is running. Use for Kubernetes liveness checks.',
  })
  @ApiOkResponse({ schema: { example: { status: 'ok' } } })
  liveness() {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({
    summary: 'Readiness probe',
    description:
      `Checks connectivity to Postgres (pgvector) and Redis. Returns 200 only when both are reachable. Use for Kubernetes readiness checks — the pod will not receive traffic until this passes.`,
  })
  @ApiOkResponse({
    description: 'All dependencies healthy',
    schema: { example: { status: 'ok', postgres: true, redis: true } },
  })
  @ApiServiceUnavailableResponse({
    description: 'One or more dependencies unavailable',
    schema: { example: { statusCode: 503, message: { postgres: true, redis: false } } },
  })
  async readiness() {
    const [postgresOk, redisOk] = await Promise.all([this.checkPostgres(), this.checkRedis()]);

    if (!postgresOk || !redisOk) {
      throw new ServiceUnavailableException({ postgres: postgresOk, redis: redisOk });
    }

    return { status: 'ok', postgres: postgresOk, redis: redisOk };
  }

  private async checkPostgres(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  private async checkRedis(): Promise<boolean> {
    try {
      return (await this.redis.ping()) === 'PONG';
    } catch {
      return false;
    }
  }
}
