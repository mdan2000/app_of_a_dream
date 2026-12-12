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
describe('natural short answers', () => {
  const basics = { interestsGoals: 'Design' };
  const style = {
    ...basics,
    comfortLevel: 4,
    preferredGroupSize: 'small',
    freeSlots: ['weekday-evening'],
  };
  const last = { ...style, budgetMax: 15 };
  it('separates style and budget by the current question', () => {
    expect(run('4, grupos pequeños', basics).json.extracted).toEqual({
      comfortLevel: 4,
      preferredGroupSize: 'small',
    });
    expect(run('4', basics).json.extracted).toEqual({ comfortLevel: 4 });
    expect(run('15', style).json.extracted).toEqual({ budgetMax: 15 });
    expect(run('0', style).json.extracted).toEqual({ budgetMax: 0 });
    expect(run('I am free on weekend mornings', basics).json.extracted.budgetMax).toBeUndefined();
  });
  it.each([
    '15,50 euros',
    '15.50 EUR',
    '-10 euros',
    '- 10 €',
    '1001 €',
    '5.000 €',
    'presupuesto -10',
    '12,5',
    '15-20 euros',
  ])('never turns %s into a valid budget', (text) => {
    expect(run(text, style).json.extracted.budgetMax).toBeUndefined();
  });
  it('allows unsupported cities and rejects non-answers', () => {
    expect(run('Granada', last).json.extracted.city).toBe('Other');
    expect(run('Vivo en A Coruña', basics).json.extracted.city).toBe('Other');
    expect(run('no sé', last).json.extracted.city).toBeUndefined();
  });
  it('keeps contributions separate from goals', () => {
    expect(
      run('Busco diseñadores y puedo ayudar con marketing digital').json.extracted,
    ).toMatchObject({ interestsGoals: 'Busco diseñadores', helpWith: 'marketing digital' });
    expect(run('I can help with SEO', basics).json.extracted).toEqual({ helpWith: 'SEO' });
  });
});
