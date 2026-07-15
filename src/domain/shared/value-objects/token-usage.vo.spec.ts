import { TokenUsageSnapshot } from './token-usage.vo';

describe('TokenUsageSnapshot', () => {
  it('reports remaining tokens and cost correctly', () => {
    const snapshot = new TokenUsageSnapshot('user-1', 3000, 0.5, 5000, 2.0);

    expect(snapshot.tokensRemaining).toBe(2000);
    expect(snapshot.costRemainingUsd).toBe(1.5);
  });

  it('never returns negative remaining values once budget is exceeded', () => {
    const snapshot = new TokenUsageSnapshot('user-1', 6000, 3.0, 5000, 2.0);

    expect(snapshot.tokensRemaining).toBe(0);
    expect(snapshot.costRemainingUsd).toBe(0);
  });

  it('flags requests that would exceed the daily token budget', () => {
    const snapshot = new TokenUsageSnapshot('user-1', 4900, 1.0, 5000, 2.0);

    expect(snapshot.wouldExceed(200, 0.01)).toBe(true);
  });

  it('flags requests that would exceed the daily cost budget even if tokens are fine', () => {
    const snapshot = new TokenUsageSnapshot('user-1', 100, 1.95, 5000, 2.0);

    expect(snapshot.wouldExceed(50, 0.1)).toBe(true);
  });

  it('allows requests that stay within both budgets', () => {
    const snapshot = new TokenUsageSnapshot('user-1', 100, 0.1, 5000, 2.0);

    expect(snapshot.wouldExceed(200, 0.01)).toBe(false);
  });
});
