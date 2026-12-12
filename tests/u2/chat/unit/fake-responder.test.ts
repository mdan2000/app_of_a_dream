import { describe, expect, it } from 'vitest';
import type { LlmRequest } from '@/contracts/llm';
import { fakeChatResponder } from '@/modules/profile-agent/chat/fake-responder';

function run(text: string, saved: Record<string, unknown> = {}, lang = 'en') {
  const request: LlmRequest = {
    system: `Reply language: ${lang}`,
    messages: [{ role: 'user', content: JSON.stringify({ saved, message: text }) }],
  };
  return fakeChatResponder(request) as {
    json: { reply: string; extracted: Record<string, unknown> };
  };
}

describe('fakeChatResponder (deterministic LLM_MODE=fake behaviour)', () => {
  it('extracts many fields from one message', () => {
    const { json } = run(
      'I want to meet founders. I am in Barcelona, budget 20 euros, comfort 4, small groups, weekday evenings',
    );
    expect(json.extracted).toMatchObject({
      city: 'Barcelona',
      budgetMax: 20,
      comfortLevel: 4,
      preferredGroupSize: 'small',
      freeSlots: ['weekday-evening'],
    });
    expect(json.extracted.interestsGoals).toContain('founders');
  });
  it('understands Spanish and free budgets', () => {
    const { json } = run(
      'Vivo en Sevilla, gratis, grupos grandes, fines de semana por la tarde',
      {},
      'es',
    );
    expect(json.extracted).toMatchObject({
      city: 'Sevilla',
      budgetMax: 0,
      preferredGroupSize: 'large',
      freeSlots: ['weekend-afternoon'],
    });
  });
  it('maps unknown cities to Other and asks the next missing question', () => {
    const { json } = run('I live in Paris', { interestsGoals: 'x' });
    expect(json.extracted.city).toBe('Other');
    expect(json.reply.length).toBeGreaterThan(0);
  });
  it('asks only for what is not saved yet', () => {
    const saved = {
      interestsGoals: 'x',
      comfortLevel: 3,
      preferredGroupSize: 'small',
      freeSlots: ['weekday-morning'],
      budgetMax: 5,
    };
    expect(run('hello', saved).json.reply).toMatch(/city/i);
  });
});
