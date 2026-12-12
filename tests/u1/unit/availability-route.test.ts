/** Fairness plan step 8: PATCH /api/me/availability, the person's own break switch. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { PATCH } from '@/app/api/me/availability/route';
import { GET as getProfile, PATCH as patchProfile } from '@/app/api/me/profile/route';
import { POST as signInApprover } from '@/app/api/auth/approver/route';
import { POST as signIn } from '@/app/api/auth/participant/route';
import { buildServices, useServices } from '@/stubs/register';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';
import { TEST_APPROVER, hashForTest } from '../factories';

const origin = 'http://localhost:3100';
let cookie = '';
const call = (method: string, body: unknown, path: string, from = origin) =>
  new Request(origin + path, {
    method,
    headers: { cookie, origin: from, 'content-type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
const availability = (body: unknown, from?: string) =>
  PATCH(call('PATCH', body, '/api/me/availability', from));
const pausedAt = async () =>
  (
    (await (await getProfile(call('GET', null, '/api/me/profile'))).json()) as {
      participant: { pausedAt: string | null };
    }
  ).participant.pausedAt;

beforeEach(async () => {
  const { world, store, venues } = memoryMatchingWorld();
  world.approvers.set(TEST_APPROVER.email, {
    email: TEST_APPROVER.email,
    displayName: 'Ana',
    passwordHash: await hashForTest(TEST_APPROVER.password),
  });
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
    call('POST', { name: 'Rafa', email: 'rafa@example.org' }, '/api/auth/participant'),
  );
  cookie = res.headers.get('set-cookie')!.split(';')[0]!;
});
afterEach(() => useServices(null));

it('pauses and resumes the signed-in participant', async () => {
  const paused = await availability({ paused: true });
  expect(paused.status).toBe(200);
  expect(await paused.json()).toMatchObject({ paused: true });
  expect(await pausedAt()).toEqual(expect.any(String));
  const back = await availability({ paused: false });
  expect(await back.json()).toEqual({ paused: false });
  expect(await pausedAt()).toBeNull();
});

it('accepts only {paused: boolean}: no other person, no other field', async () => {
  for (const body of [{}, { paused: 'yes' }, { paused: true, participantId: 'someone' }]) {
    expect((await availability(body)).status).toBe(400);
  }
  expect(await pausedAt()).toBeNull();
});

it('the profile edit route cannot change it', async () => {
  for (const body of [{ pausedAt: '2026-12-11T10:00:00Z' }, { paused: true }]) {
    expect((await patchProfile(call('PATCH', body, '/api/me/profile'))).status).toBe(400);
  }
  expect(await pausedAt()).toBeNull();
});

it('needs a same-origin participant session', async () => {
  expect((await availability({ paused: true }, 'https://evil.example')).status).toBe(403);
  cookie = '';
  expect((await availability({ paused: true })).status).toBe(401);
  const approver = await signInApprover(call('POST', TEST_APPROVER, '/api/auth/approver'));
  cookie = approver.headers.get('set-cookie')!.split(';')[0]!;
  expect((await availability({ paused: true })).status).toBe(401);
});
