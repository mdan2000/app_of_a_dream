/**
 * My-meetings plan step 3: GET /api/me/meetings lists the signed-in participant's upcoming and
 * current meetings (newest first) with time, place, place link, price, reason and state.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POST as signInApprover } from '@/app/api/auth/approver/route';
import { POST as signInParticipant } from '@/app/api/auth/participant/route';
import { GET as myMeetings } from '@/app/api/me/meetings/route';
import { FakeLlm } from '@/lib/llm/fake';
import { buildServices, useServices, type AppServices } from '@/stubs/register';
import { TEST_APPROVER, hashForTest } from '../../u1/factories';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { FRIDAY } from '../../u3/factories';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';

const origin = 'http://localhost:3100';
const PLACE = 'https://maps.app.goo.gl/abc123';
/** FRIDAY is 2026-12-11T10:00Z: one meeting is over, one started an hour ago, two are ahead. */
const PAST = '2026-12-10T18:30:00.000Z';
const CURRENT = '2026-12-11T09:00:00.000Z';
const SOON = '2026-12-15T18:30:00.000Z';
const LATER = '2026-12-17T18:30:00.000Z';

let app: AppServices;
let clock = FRIDAY;
let world: ReturnType<typeof memoryMatchingWorld>['world'];

const call = (path: string, init: { method?: string; body?: unknown; cookie?: string } = {}) =>
  new Request(origin + path, {
    method: init.method ?? 'GET',
    headers: {
      origin,
      'content-type': 'application/json',
      ...(init.cookie ? { cookie: init.cookie } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0]!;

async function member(name: string) {
  const res = await signInParticipant(
    call('/api/auth/participant', {
      method: 'POST',
      body: { name, email: `${name}@example.com` },
    }),
  );
  const { participantId } = (await res.json()) as { participantId: string };
  return { id: participantId, cookie: cookieOf(res) };
}

/** An approved Madrid meeting of these people at `slotDateTime`; returns its ticket id. */
async function meeting(
  people: Array<{ id: string }>,
  slotDateTime: string,
  venue: { name?: string; mapUrl?: string; pricePerPerson?: number } = {},
) {
  const groupId = `g${world.groups.length + 1}`;
  const place = await world.addVenue({
    city: 'Madrid',
    name: venue.name ?? `Venue ${groupId}`,
    address: 'Atocha 10',
    hostName: 'Lucía',
    pricePerPerson: venue.pricePerPerson ?? 0,
    ...(venue.mapUrl ? { mapUrl: venue.mapUrl } : {}),
  });
  world.groups.push({
    groupId,
    city: 'Madrid',
    memberIds: people.map((p) => p.id),
    sharedSlot: 'weekday-evening',
    slotDateTime,
    budgetCap: 10,
    reason: `Reason ${groupId}`,
    status: 'pending',
    roundId: null,
    createdAt: new Date(),
  });
  await world.createTicketIfAbsent(groupId);
  const ticket = world.tickets.find((t) => t.groupId === groupId)!;
  // Approved while the meeting was still ahead (a meeting cannot be approved once it starts).
  clock = new Date(Date.parse(slotDateTime) - 86_400_000);
  expect(await app.tickets.approve(ticket.ticketId, place.venueId)).toBe('approved');
  clock = FRIDAY;
  return ticket.ticketId;
}

const invitationOf = (ticketId: string, participantId: string) =>
  world.invitations.find((i) => i.ticketId === ticketId && i.participantId === participantId)!
    .invitationId;

beforeEach(() => {
  const matching = memoryMatchingWorld();
  world = matching.world;
  app = buildServices(
    {
      identityRepo: world,
      matchingStore: matching.store,
      venueLookup: matching.venues,
      ticketStore: world,
      agentStore: new MemoryAgentStore(),
      llm: new FakeLlm(),
      pingDb: async () => true,
    },
    () => clock,
  );
  useServices(app);
});
afterEach(() => useServices(null));

describe('MeetingsService.myMeetings', () => {
  it('lists upcoming and current meetings, newest first, with place, link, price and reason', async () => {
    const people = await Promise.all(['a', 'b', 'c'].map(member));
    const past = await meeting(people, PAST);
    const current = await meeting(people, CURRENT);
    const soon = await meeting(people, SOON, {
      name: 'Biblioteca',
      mapUrl: PLACE,
      pricePerPerson: 8,
    });
    const later = await meeting(people, LATER);
    const mine = await app.tickets.myMeetings(people[0]!.id);
    expect(mine.map((m) => m.invitationId)).toEqual([
      invitationOf(later, people[0]!.id),
      invitationOf(soon, people[0]!.id),
      invitationOf(current, people[0]!.id),
    ]);
    expect(mine.map((m) => m.invitationId)).not.toContain(invitationOf(past, people[0]!.id));
    expect(mine[1]).toEqual({
      invitationId: invitationOf(soon, people[0]!.id),
      slotDateTime: SOON,
      venueName: 'Biblioteca',
      address: 'Atocha 10',
      city: 'Madrid',
      mapUrl: PLACE,
      pricePerPerson: 8,
      reason: 'Reason g3',
      response: null,
      state: 'invited',
      started: false,
    });
    expect(mine[0]!.mapUrl).toMatch(/^https:\/\/www\.google\.com\/maps\/search\//);
    expect(mine[2]).toMatchObject({ started: true, state: 'invited' });
  });

  it('shows going, updated and cancelled; leaves out meetings the person left or was removed from', async () => {
    const people = await Promise.all(['a', 'b', 'c', 'd'].map(member));
    const [a] = people;
    const going = await meeting(people, '2026-12-14T18:30:00.000Z');
    const changed = await meeting(people, SOON);
    const cancelled = await meeting(people, LATER);
    await app.tickets.respond(invitationOf(going, a!.id), a!.id, 'yes');
    await app.tickets.respond(invitationOf(changed, a!.id), a!.id, 'yes');
    const otherVenue = await world.addVenue({
      city: 'Madrid',
      name: 'Otro',
      address: 'Sol 1',
      hostName: 'Pepe',
      pricePerPerson: 0,
    });
    await app.tickets.changeVenue(changed, otherVenue.venueId);
    await app.tickets.cancelMeeting(cancelled);
    const states = Object.fromEntries(
      (await app.tickets.myMeetings(a!.id)).map((m) => [m.invitationId, m.state]),
    );
    expect(states).toEqual({
      [invitationOf(going, a!.id)]: 'going',
      [invitationOf(changed, a!.id)]: 'updated',
      [invitationOf(cancelled, a!.id)]: 'cancelled',
    });

    const [, b, c] = people;
    await app.tickets.respond(invitationOf(going, b!.id), b!.id, 'no');
    await app.tickets.removeMember(changed, c!.id);
    expect((await app.tickets.myMeetings(b!.id)).map((m) => m.invitationId)).not.toContain(
      invitationOf(going, b!.id),
    );
    expect((await app.tickets.myMeetings(c!.id)).map((m) => m.invitationId)).not.toContain(
      invitationOf(changed, c!.id),
    );
  });

  it('is empty for someone with no meetings', async () => {
    const lonely = await member('lonely');
    expect(await app.tickets.myMeetings(lonely.id)).toEqual([]);
  });
});

describe('GET /api/me/meetings', () => {
  it('gives a participant only their own meetings', async () => {
    const people = await Promise.all(['a', 'b', 'c'].map(member));
    const outsider = await member('outsider');
    const ticket = await meeting(people, SOON);
    const res = await myMeetings(call('/api/me/meetings', { cookie: people[0]!.cookie }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as Array<{ invitationId: string }>;
    expect(body.map((m) => m.invitationId)).toEqual([invitationOf(ticket, people[0]!.id)]);
    const theirs = await myMeetings(call('/api/me/meetings', { cookie: outsider.cookie }));
    expect(await theirs.json()).toEqual([]);
  });

  it('refuses signed-out callers and approvers (401)', async () => {
    expect((await myMeetings(call('/api/me/meetings'))).status).toBe(401);
    world.approvers.set(TEST_APPROVER.email, {
      email: TEST_APPROVER.email,
      displayName: 'Ana',
      passwordHash: await hashForTest(TEST_APPROVER.password),
    });
    const signed = await signInApprover(
      call('/api/auth/approver', { method: 'POST', body: TEST_APPROVER }),
    );
    const res = await myMeetings(call('/api/me/meetings', { cookie: cookieOf(signed) }));
    expect(res.status).toBe(401);
  });
});
