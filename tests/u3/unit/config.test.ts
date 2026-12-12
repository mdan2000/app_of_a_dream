import { afterEach, describe, expect, it } from 'vitest';
import { matchingConfig } from '@/modules/matching/config';

describe('matching config (FR6.1, FR6.4, AC4.2.6)', () => {
  afterEach(() => {
    delete process.env.MATCHING_ROUND_THRESHOLD;
  });

  it('defaults: threshold 6, 2 retries, groups of 3-15, a 60 s round', () => {
    expect(matchingConfig()).toEqual({
      roundThreshold: 6,
      retryRounds: 2,
      minGroup: 3,
      maxGroup: 15,
      roundBudgetMs: 60_000,
    });
  });

  it('reads MATCHING_ROUND_THRESHOLD and refuses bad values', () => {
    process.env.MATCHING_ROUND_THRESHOLD = '8';
    expect(matchingConfig().roundThreshold).toBe(8);
    process.env.MATCHING_ROUND_THRESHOLD = ' ';
    expect(matchingConfig().roundThreshold).toBe(6);
    for (const bad of ['2', 'six', '6.5']) {
      process.env.MATCHING_ROUND_THRESHOLD = bad;
      expect(() => matchingConfig()).toThrow('MATCHING_ROUND_THRESHOLD');
    }
  });
});
