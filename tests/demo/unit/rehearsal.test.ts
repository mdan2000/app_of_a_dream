import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { personForRun, rehearsalGuide } from '@/modules/demo/rehearsal';
import { extractProfile } from '@/modules/agent-gateway/extract';

vi.mock('@/modules/demo/store', () => ({ latestRun: async () => ({ runId: 'current' }) }));
beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('LOCAL_REHEARSAL', 'true');
  vi.stubEnv('DEMO_MODE', 'true');
  vi.stubEnv('LLM_MODE', 'fake');
  vi.stubEnv('DEMO_PERSON_EMAIL', 'alex@example.test');
});
afterEach(() => {
  vi.unstubAllEnvs();
});
it('expires stale links and tool calls after reset', async () => {
  expect(await rehearsalGuide('https://example.test', 'old')).not.toContain('current');
  expect(await rehearsalGuide('https://example.test', 'current')).toContain('linkCode: current');
  await expect(personForRun('old')).rejects.toThrow('expired');
  expect(await personForRun('current')).toBe('alex@example.test');
});
it('leaves normal demo codes alone outside local development', async () => {
  vi.stubEnv('NODE_ENV', 'production');
  expect(await personForRun('user@example.test')).toBe('user@example.test');
});
it('uses only validated profile fields from the personal agent', async () => {
  const complete = vi.fn();
  expect(
    await extractProfile(
      { complete },
      { kind: 'description', text: '{"city":"Madrid","email":"ignored","budgetMax":-2}' },
    ),
  ).toEqual({ city: 'Madrid' });
  expect(complete).not.toHaveBeenCalled();
});

it('only shares introductions for guests who are still attending', async () => {
  const { tableIntroductions, FOUNDER_TABLE } = await import('@/modules/demo/people');
  expect(FOUNDER_TABLE).toHaveLength(5);
  const intros = tableIntroductions(['Alex', 'James', 'Diego', 'Laura']);
  expect(intros).toHaveLength(3);
  expect(intros.join(' ')).toContain('Seed investor');
  expect(intros.join(' ')).not.toMatch(/Sofía|Marta/);
});

it('times from the actual message, skipping early link previews and simulated mail', async () => {
  const { summary } = await import('@/modules/demo/metrics');
  const event = (kind: string, seconds: number, actor = 'dege') => ({
    kind,
    actor,
    at: new Date(seconds * 1000).toISOString(),
  });
  expect(
    summary([
      event('guide', 1),
      event('whatsapp', 10),
      event('guide', 12),
      event('mcp', 20),
      event('profile', 21),
      event('email', 22, 'email'),
      event('email', 24),
      event('confirmed', 35),
      event('reply', 39),
    ]),
  ).toMatchObject({
    clock: 'whatsapp',
    guide: 2,
    mcp: 10,
    profile: 11,
    invite: 14,
    confirmation: 25,
    reply: 29,
    confirmationToWhatsApp: 4,
  });
  expect(summary([])).toMatchObject({ profile: null, confirmed: false, reply: null });
});

it('separates the email signal, pre-confirmation acknowledgment and later message', async () => {
  const { summary } = await import('@/modules/demo/metrics');
  const events = [
    'whatsapp',
    'reply',
    'signal',
    'check',
    'updates',
    'confirmed',
    'after_confirmation',
  ].map((kind, i) => ({ kind, actor: 'agent:Alex', at: new Date(i * 2000).toISOString() }));
  expect(summary(events)).toMatchObject({
    reply: 2,
    signalToRead: 2,
    confirmation: 10,
    afterConfirmation: 12,
    confirmationToWhatsApp: 2,
  });
});
