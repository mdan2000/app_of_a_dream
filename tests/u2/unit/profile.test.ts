import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { GET, PATCH } from '@/app/api/me/profile/route';
import { POST } from '@/app/api/auth/participant/route';
import { buildServices, useServices } from '@/stubs/register';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';

const origin = 'http://localhost:3100';
let cookie = '';
function request(method: string, body?: unknown, path = '/api/me/profile') {
  return new Request(origin + path, {
    method,
    headers: { cookie, origin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}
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
  const res = await POST(
    request('POST', { name: 'Rafa', email: 'rafa@example.org' }, '/api/auth/participant'),
  );
  cookie = res.headers.get('set-cookie')!.split(';')[0]!;
});
afterEach(() => useServices(null));

it('saves edits and a free budget for the signed-in participant', async () => {
  const patch = { budgetMax: 0, city: 'Madrid', invitationChannel: 'email' };
  expect((await PATCH(request('PATCH', patch))).status).toBe(200);
  expect(await (await GET(request('GET'))).json()).toMatchObject({ participant: patch });
});
it('rejects attempts to edit another profile or choose an unlinked agent', async () => {
  for (const patch of [
    { participantId: 'someone', city: 'Madrid' },
    { budgetMax: -1 },
    { invitationChannel: 'agent' },
  ]) {
    expect((await PATCH(request('PATCH', patch))).status).toBe(400);
  }
  expect(await (await GET(request('GET'))).json()).toMatchObject({
    participant: { city: null, invitationChannel: 'app' },
  });
});
it('requires a participant session to read or edit', async () => {
  cookie = '';
  expect((await GET(request('GET'))).status).toBe(401);
  expect((await PATCH(request('PATCH', { city: 'Madrid' }))).status).toBe(401);
});
