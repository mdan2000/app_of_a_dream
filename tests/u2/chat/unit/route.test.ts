import { MemoryAgentStore } from '../../../u6/fakes/memory-agent-store';
import { vi, afterEach, beforeEach, expect, it } from 'vitest';
import { POST } from '@/app/api/chat/messages/route';
import { POST as signIn } from '@/app/api/auth/participant/route';
import { buildServices, useServices } from '@/stubs/register';
import { memoryMatchingWorld } from '../../../u3/fakes/memory-matching-world';

vi.mock('@/modules/profile-agent/chat/history', () => ({ saveTurn: vi.fn() }));
const origin = 'http://localhost:3100';
let cookie = '';
const call = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(origin + path, {
    method: 'POST',
    headers: { cookie, origin, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

beforeEach(async () => {
  const { world, store, venues } = memoryMatchingWorld();
  useServices(
    buildServices({
      identityRepo: world,
      matchingStore: store,
      venueLookup: venues,
      ticketStore: world,
      agentStore: new MemoryAgentStore(),
      pingDb: async () => true,
    }),
  );
  cookie = '';
  const res = await signIn(
    call('/api/auth/participant', { name: 'Rafa', email: 'rafa@example.org' }),
  );
  cookie = res.headers.get('set-cookie')!.split(';')[0]!;
});
afterEach(() => useServices(null));

it('answers with reply, progress and complete using the fake model (no API key)', async () => {
  const res = await POST(
    call('/api/chat/messages', { text: 'I want to meet founders in Madrid, 10 euros' }),
  );
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body).toMatchObject({ progress: { of: 5 }, complete: false });
  expect(body.progress.done).toBeGreaterThanOrEqual(3);
  expect(typeof body.reply).toBe('string');
});
it('completes a profile over two messages', async () => {
  await POST(
    call('/api/chat/messages', { text: 'I want to meet founders. Madrid, budget 10 euros' }),
  );
  const res = await POST(
    call('/api/chat/messages', { text: 'comfort 4, medium groups, weekend evenings' }),
  );
  expect(await res.json()).toMatchObject({ progress: { done: 5, of: 5 }, complete: true });
});
it('requires a participant session', async () => {
  cookie = '';
  expect((await POST(call('/api/chat/messages', { text: 'hi' }))).status).toBe(401);
});
it('rejects bad bodies and cross-origin posts', async () => {
  expect((await POST(call('/api/chat/messages', { text: '' }))).status).toBe(400);
  expect((await POST(call('/api/chat/messages', { nope: 1 }))).status).toBe(400);
  expect(
    (await POST(call('/api/chat/messages', { text: 'hi' }, { origin: 'http://evil.test' }))).status,
  ).toBe(403);
});
it('flags out-of-area cities in Spanish when the lang cookie says es', async () => {
  const res = await POST(
    call('/api/chat/messages', { text: 'Vivo en París' }, { cookie: `${cookie}; lang=es` }),
  );
  const body = await res.json();
  expect(body.outOfArea).toBe(true);
  expect(body.reply).toContain('Valencia y Sevilla');
});
