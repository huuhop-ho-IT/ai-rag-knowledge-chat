import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../postgres.constants';
import { ITokenUsageRepository } from '../../../domain/conversation/repositories/conversation.repository.interface';

@Injectable()
export class TokenUsagePostgresRepository implements ITokenUsageRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async getTodayUsage(userId: string): Promise<{ tokensUsed: number; costUsd: number }> {
    const result = await this.pool.query(
      `SELECT tokens_used, cost_usd FROM token_usage WHERE user_id = $1 AND usage_date = CURRENT_DATE`,
      [userId],
    );
    const row = result.rows[0];
    return { tokensUsed: row?.tokens_used ?? 0, costUsd: parseFloat(row?.cost_usd ?? '0') };
  }

  async incrementUsage(userId: string, tokens: number, costUsd: number): Promise<void> {
    await this.pool.query(
      `INSERT INTO token_usage (user_id, usage_date, tokens_used, cost_usd)
       VALUES ($1, CURRENT_DATE, $2, $3)
       ON CONFLICT (user_id, usage_date)
       DO UPDATE SET tokens_used = token_usage.tokens_used + $2, cost_usd = token_usage.cost_usd + $3`,
      [userId, tokens, costUsd],
    );
  }
}
