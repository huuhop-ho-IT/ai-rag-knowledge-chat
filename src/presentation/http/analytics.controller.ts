import { Controller, Get, Param } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AnalyticsService } from '../../infrastructure/analytics/analytics.service';
import { GetUsageUseCase } from '../../application/conversation/use-cases/get-usage.use-case';

@ApiTags('analytics')
@Controller()
export class AnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly getUsageUseCase: GetUsageUseCase,
  ) {}

  @Get('analytics/summary')
  @ApiOperation({
    summary: 'System-wide analytics summary',
    description:
      'Returns aggregate counters updated in real-time via Redis pipelines on every request: total conversations, messages, tokens consumed, average response latency, and cache hit rate.',
  })
  @ApiOkResponse({
    description: 'Analytics summary',
    schema: {
      example: {
        totalConversations: 12,
        totalMessages: 47,
        totalTokensUsed: 18340,
        averageLatencyMs: 380,
        cacheHitRate: 0.34,
        messagesToday: 15,
      },
    },
  })
  async summary() {
    return this.analyticsService.getSummary();
  }

  @Get('usage/:userId')
  @ApiOperation({
    summary: "Check a user's daily token & cost budget",
    description:
      'Shows how many tokens and how much USD a user has consumed today, plus how much budget remains. The gateway enforces these limits pre-flight — a request that would exceed either budget is rejected with 429 before any LLM call is made.',
  })
  @ApiParam({ name: 'userId', description: 'User identifier', example: 'user-42' })
  @ApiOkResponse({
    description: "User's daily usage snapshot",
    schema: {
      example: {
        userId: 'user-42',
        tokensUsedToday: 3420,
        tokensRemaining: 46580,
        dailyTokenBudget: 50000,
        costUsdToday: 0.000513,
        costRemainingUsd: 1.999487,
        dailyCostBudgetUsd: 2.0,
      },
    },
  })
  async usage(@Param('userId') userId: string) {
    const snapshot = await this.getUsageUseCase.execute(userId);
    return {
      userId: snapshot.userId,
      tokensUsedToday: snapshot.tokensUsedToday,
      tokensRemaining: snapshot.tokensRemaining,
      dailyTokenBudget: snapshot.dailyTokenBudget,
      costUsdToday: snapshot.costUsdToday,
      costRemainingUsd: snapshot.costRemainingUsd,
      dailyCostBudgetUsd: snapshot.dailyCostBudgetUsd,
    };
  }
}
