import { describe, expect, it } from 'vitest';
import { mayResetDatabase } from '@/modules/demo-data/reset';

const TEST_URL = 'postgresql://u:p@127.0.0.1:5433/app_test';

describe('mayResetDatabase', () => {
  it('allows the demo database', () => {
    expect(mayResetDatabase('app_demo', {})).toBe(true);
  });

  it('allows the test database only while the test URL is the one in use', () => {
    const env = { NODE_ENV: 'test', TEST_DATABASE_URL: TEST_URL, DATABASE_URL: TEST_URL };
    expect(mayResetDatabase('app_test', env)).toBe(true);
    expect(mayResetDatabase('app_test', { ...env, DATABASE_URL: 'postgresql://prod/neondb' })).toBe(
      false,
    );
    expect(mayResetDatabase('app_test', { ...env, NODE_ENV: 'production' })).toBe(false);
  });

  it('refuses when neither URL is set, even under NODE_ENV=test', () => {
    expect(mayResetDatabase('neondb', { NODE_ENV: 'test' })).toBe(false);
    expect(
      mayResetDatabase('neondb', { NODE_ENV: 'test', TEST_DATABASE_URL: ' ', DATABASE_URL: ' ' }),
    ).toBe(false);
  });
});
