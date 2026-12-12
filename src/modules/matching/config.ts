/** U3 Matching settings (FR6.1, FR6.4, AC4.2.6). Values come from env with safe defaults. */

export interface MatchingConfig {
  /** Complete, ungrouped profiles in one city needed to start a round automatically (FR6.1). */
  roundThreshold: number;
  /** Rounds a person is retried in before the +1 fallback (FR6.4). */
  retryRounds: number;
  minGroup: number;
  maxGroup: number;
  /** Time budget for one round, including Claude (AC4.2.6). */
  roundBudgetMs: number;
}

function intFromEnv(name: string, fallback: number, min: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${name} must be an integer >= ${min}, got "${raw}"`);
  }
  return value;
}

export function matchingConfig(): MatchingConfig {
  return {
    roundThreshold: intFromEnv('MATCHING_ROUND_THRESHOLD', 6, 3),
    retryRounds: 2,
    minGroup: 3,
    maxGroup: 15,
    roundBudgetMs: 60_000,
  };
}
