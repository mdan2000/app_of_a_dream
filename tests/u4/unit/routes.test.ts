import { afterEach, beforeEach, expect, it } from 'vitest';
import { POST as signInApprover } from '@/app/api/auth/approver/route';
import { POST as signInParticipant } from '@/app/api/auth/participant/route';
import { GET as getInvitation } from '@/app/api/invitations/[id]/route';
import { POST as respond } from '@/app/api/invitations/[id]/respond/route';
import { GET as listTickets } from '@/app/api/meetings/tickets/route';
import { FakeLlm } from '@/lib/llm/fake';
import { buildServices, useServices, type AppServices } from '@/stubs/register';
import { TEST_APPROVER, hashForTest } from '../../u1/factories';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';

const origin = 'http://localhost:3100';
let app: AppServices;
let world: ReturnType<typeof memoryMatchingWorld>['world'];

const call = (
  path: string,
  init: { method?: string; body?: unknown; cookie?: string; origin?: string } = {},
) =>
  new Request(origin + path, {
    method: init.method ?? 'GET',
    headers: {
      origin: init.origin ?? origin,
      'content-type': 'application/json',
      ...(init.cookie ? { cookie: init.cookie } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]!;

async function member(name: string) {
  const res = await signInParticipant(
    call('/api/auth/participant', { method: 'POST', body: { name, email: `${name}@example.com` } }),
  );
  const { participantId } = (await res.json()) as { participantId: string };
  return { id: participantId, cookie: cookieOf(res) };
}

/** An approved Madrid meeting of `n` members; returns the members with their invitation ids. */
async function meeting(n: number) {
  const members = await Promise.all(Array.from({ length: n }, (_, i) => member(`m${i}`)));
  const venue = await world.addVenue({
    city: 'Madrid',
    name: 'Biblioteca',
    address: 'Atocha 10',
    hostName: 'Lucía',
    pricePerPerson: 0,
  });
  world.groups.push({
    groupId: 'g1',
    city: 'Madrid',
    memberIds: members.map((m) => m.id),
    sharedSlot: 'weekday-evening',
    slotDateTime: '2026-12-15T18:30:00.000Z',
    budgetCap: 5,
    reason: 'r',
    status: 'pending',
    roundId: null,
    createdAt: new Date(),
  });
  await app.tickets.handleGroupFormed({
    groupId: 'g1',
    city: 'Madrid',
    memberIds: [],
    sharedSlot: 'weekday-evening',
    slotDateTime: '',
    budgetCap: 5,
    reason: '',
  });
  const [ticket] = await app.tickets.listPending();
  await app.tickets.approve(ticket!.ticketId, venue.venueId);
  return members.map((m) => ({
    ...m,
    invitationId: world.invitations.find((i) => i.participantId === m.id)!.invitationId,
  }));
}

beforeEach(() => {
  const matching = memoryMatchingWorld();
  world = matching.world;
  app = buildServices({
    identityRepo: world,
    matchingStore: matching.store,
    venueLookup: matching.venues,
    ticketStore: world,
    agentStore: new MemoryAgentStore(),
    llm: new FakeLlm(),
    pingDb: async () => true,
  });
  useServices(app);
});
afterEach(() => useServices(null));

const post = (
  m: { invitationId: string; cookie: string },
  body: unknown,
  extra: { origin?: string; cookie?: string } = {},
) =>
  respond(
    call(`/api/invitations/${m.invitationId}/respond`, {
      method: 'POST',
      body,
      cookie: extra.cookie ?? m.cookie,
      origin: extra.origin,
    }),
    {
      params: Promise.resolve({ id: m.invitationId }),
    },
  );

it('records "I\'ll be there" and "Can\'t go" for the invitation\'s owner', async () => {
  const [a, b] = await meeting(4);
  expect(await (await post(a!, { response: 'yes' })).json()).toEqual({
    outcome: 'recorded',
    meetingCancelled: false,
  });
  expect(await (await post(b!, { response: 'no' })).json()).toEqual({
    outcome: 'left',
    meetingCancelled: false,
  });
  const view = await getInvitation(
    call(`/api/invitations/${a!.invitationId}`, { cookie: a!.cookie }),
    { params: Promise.resolve({ id: a!.invitationId }) },
  );
  expect(await view.json()).toMatchObject({
    response: 'yes',
    cancelled: false,
    venueName: 'Biblioteca',
  });
});

it('guards the respond route: session, same origin, body, ownership', async () => {
  const [a, b] = await meeting(3);
  expect((await post(a!, { response: 'yes' }, { cookie: '' })).status).toBe(401);
  expect((await post(a!, { response: 'yes' }, { origin: 'http://evil.test' })).status).toBe(403);
  expect((await post(a!, { response: 'maybe' })).status).toBe(400);
  expect((await post(a!, {})).status).toBe(400);
  expect((await post(a!, { response: 'yes' }, { cookie: b!.cookie })).status).toBe(404);
});

it('reports a cancelled meeting after too many declines', async () => {
  const [a, b, c] = await meeting(3);
  expect(await (await post(a!, { response: 'no' })).json()).toEqual({
    outcome: 'left',
    meetingCancelled: true,
  });
  expect(await (await post(b!, { response: 'yes' })).json()).toEqual({
    outcome: 'cancelled',
    meetingCancelled: true,
  });
  expect((await app.status.getStatus(c!.id)).state).toBe('cancelled');
});

it('lists pending and approved meetings with attendance for the approver', async () => {
  const [a] = await meeting(3);
  await post(a!, { response: 'yes' });
  world.approvers.set(TEST_APPROVER.email, {
    email: TEST_APPROVER.email,
    displayName: 'Ana',
    passwordHash: await hashForTest(TEST_APPROVER.password),
  });
  const signed = await signInApprover(
    call('/api/auth/approver', { method: 'POST', body: TEST_APPROVER }),
  );
  const res = await listTickets(call('/api/meetings/tickets', { cookie: cookieOf(signed) }));
  const body = (await res.json()) as Array<{ status: string; attendance?: unknown }>;
  expect(body).toHaveLength(1);
  expect(body[0]).toMatchObject({
    status: 'approved',
    attendance: { accepted: 1, declined: 0, noAnswer: 2 },
  });
});
