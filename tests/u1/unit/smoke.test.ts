import { describe, expect, it } from 'vitest';

describe('test runner bootstrap', () => {
  it('runs with the fake LLM selected and no real Anthropic key', () => {
    expect(process.env.LLM_MODE).toBe('fake');
    expect(process.env.ANTHROPIC_API_KEY).toBeUndefined();
  });
});
