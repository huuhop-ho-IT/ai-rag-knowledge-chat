/**
 * Immutable value object representing how much of a user's daily budget has
 * been consumed. Used by RateLimiterService to decide whether to allow,
 * throttle, or reject an incoming LLM request before it costs any money.
 */
export class TokenUsageSnapshot {
  constructor(
    public readonly userId: string,
    public readonly tokensUsedToday: number,
    public readonly costUsdToday: number,
    public readonly dailyTokenBudget: number,
    public readonly dailyCostBudgetUsd: number,
  ) {}

  get tokensRemaining(): number {
    return Math.max(0, this.dailyTokenBudget - this.tokensUsedToday);
  }

  get costRemainingUsd(): number {
    return Math.max(0, this.dailyCostBudgetUsd - this.costUsdToday);
  }

  wouldExceed(estimatedTokens: number, estimatedCostUsd: number): boolean {
    return (
      this.tokensUsedToday + estimatedTokens > this.dailyTokenBudget ||
      this.costUsdToday + estimatedCostUsd > this.dailyCostBudgetUsd
    );
  }
}
