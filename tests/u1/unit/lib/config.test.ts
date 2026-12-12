import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '@/lib/config';

const SECRET = 'x'.repeat(40);
const runtimeEnv = {
  DATABASE_URL: 'postgresql://u:p@h:5432/db',
  SESSION_SECRET: SECRET,
  INTERNAL_TOKEN: 'token-value',
  ANTHROPIC_API_KEY: 'test-key-placeholder',
  NODE_ENV: 'test',
};

describe('config', () => {
  it('loads the runtime variables', () => {
    const config = loadConfig('runtime', runtimeEnv);
    expect(config.databaseUrl).toBe(runtimeEnv.DATABASE_URL);
    expect(config.sessionSecret).toBe(SECRET);
    expect(config.llmMode).toBe('real');
    expect(config.llmTotalBudgetMs).toBe(41_000);
  });

  it('names every missing variable', () => {
    const env: Record<string, string> = { ...runtimeEnv };
    delete env.SESSION_SECRET;
    delete env.INTERNAL_TOKEN;
    expect(() => loadConfig('runtime', env)).toThrow(ConfigError);
    try {
      loadConfig('runtime', env);
    } catch (error) {
      expect((error as ConfigError).missing).toEqual(['SESSION_SECRET', 'INTERNAL_TOKEN']);
      expect((error as Error).message).toContain('SESSION_SECRET');
    }
  });

  it('does not require seed-only variables at runtime', () => {
    expect(() => loadConfig('runtime', runtimeEnv)).not.toThrow();
  });

  it('requires the seed variables for the seed script only', () => {
    expect(() => loadConfig('seed', { DATABASE_URL: runtimeEnv.DATABASE_URL })).toThrow(
      /SEED_APPROVER_EMAIL, SEED_APPROVER_PASSWORD/,
    );
    const seed = loadConfig('seed', {
      DATABASE_URL: runtimeEnv.DATABASE_URL,
      SEED_APPROVER_EMAIL: 'a@b.test',
      SEED_APPROVER_PASSWORD: 'long-password-value',
    });
    expect(seed.seedApproverEmail).toBe('a@b.test');
  });

  it('does not need the Anthropic key when LLM_MODE=fake', () => {
    const env: Record<string, string> = { ...runtimeEnv, LLM_MODE: 'fake' };
    delete env.ANTHROPIC_API_KEY;
    expect(loadConfig('runtime', env).llmMode).toBe('fake');
  });

  it('rejects a session secret shorter than 32 characters', () => {
    expect(() => loadConfig('runtime', { ...runtimeEnv, SESSION_SECRET: 'short' })).toThrow(
      /SESSION_SECRET/,
    );
  });

  it('reads LLM_TOTAL_BUDGET_MS and rejects a non-number', () => {
    expect(
      loadConfig('runtime', { ...runtimeEnv, LLM_TOTAL_BUDGET_MS: '25000' }).llmTotalBudgetMs,
    ).toBe(25_000);
    expect(() => loadConfig('runtime', { ...runtimeEnv, LLM_TOTAL_BUDGET_MS: 'abc' })).toThrow(
      /LLM_TOTAL_BUDGET_MS/,
    );
  });
});
