/**
 * Meetings plan steps 3-5 through the real wiring (buildServices: U3 handlers subscribed) and
 * the route handlers: the approver lists, cancels and changes meetings.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POST as signInApprover } from '@/app/api/auth/approver/route';
import { POST as signInParticipant } from '@/app/api/auth/participant/route';
import { POST as cancelRoute } from '@/app/api/meetings/[ticketId]/cancel/route';
import { POST as removeRoute } from '@/app/api/meetings/[ticketId]/members/[participantId]/remove/route';
import { POST as timeRoute } from '@/app/api/meetings/[ticketId]/time/route';
import { POST as venueRoute } from '@/app/api/meetings/[ticketId]/venue/route';
import { GET as listMeetings } from '@/app/api/meetings/route';
import { POST as approveRoute } from '@/app/api/meetings/tickets/[id]/approve/route';
import type { Participant, Slot } from '@/contracts/identity';
import { FakeLlm } from '@/lib/llm/fake';
import { buildServices, useServices, type AppServices } from '@/stubs/register';
import { TEST_APPROVER, hashForTest } from '../../u1/factories';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';

const origin = 'http://localhost:3100';
const START = '2026-12-15T18:30:00.000Z';
let app: AppServices;
let matching: ReturnType<typeof memoryMatchingWorld>;
let world: ReturnType<typeof memoryMatchingWorld>['world'];
let clock: Date;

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

async function approverCookie() {
  world.approvers.set(TEST_APPROVER.email, {
    email: TEST_APPROVER.email,
    displayName: 'Ana',
    passwordHash: await hashForTest(TEST_APPROVER.password),
  });
  return cookieOf(
    await signInApprover(call('/api/auth/approver', { method: 'POST', body: TEST_APPROVER })),
  );
}

async function participantCookie() {
  return cookieOf(
    await signInParticipant(
      call('/api/auth/participant', {
        method: 'POST',
        body: { name: 'Pepa', email: 'pepa@example.com' },
      }),
    ),
  );
}

let n = 0;
/** An approved Madrid meeting; members are free on weekday evenings and weekend mornings. */
async function meeting(
  size: number,
  slotDateTime = START,
  options: { approve?: boolean; freeSlots?: Slot[] } = {},
) {
  const members: Participant[] = [];
  for (let i = 0; i < size; i += 1) {
    n += 1;
    members.push(
      await world.addParticipant({
        name: `Member ${n}`,
        email: `member${n}@example.com`,
        city: 'Madrid',
        freeSlots: options.freeSlots ?? ['weekday-evening', 'weekend-morning'],
        budgetMax: 10,
        profileStatus: 'complete',
      }),
    );
  }
  const venue = await world.addVenue({
    city: 'Madrid',
    name: `Venue ${n}`,
    address: 'Calle 1',
    hostName: 'Lola',
    pricePerPerson: 0,
  });
  const groupId = `g${world.groups.length + 1}`;
  world.groups.push({
    groupId,
    city: 'Madrid',
    memberIds: members.map((m) => m.participantId),
    sharedSlot: 'weekday-evening',
    slotDateTime,
    budgetCap: 10,
    reason: 'You share evenings',
    status: 'pending',
    roundId: null,
    createdAt: new Date(),
  });
  await world.createTicketIfAbsent(groupId);
  const ticketId = world.tickets.find((t) => t.groupId === groupId)!.ticketId;
  if (options.approve !== false) {
    // Approved while the meeting was still ahead (a meeting cannot be approved once it starts).
    const today = clock;
    clock = new Date(Date.parse(slotDateTime) - 86_400_000);
    expect(await app.tickets.approve(ticketId, venue.venueId)).toBe('approved');
    clock = today;
  }
  const inv = (i: number) =>
    world.invitations.find(
      (x) => x.ticketId === ticketId && x.participantId === members[i]!.participantId,
    )!;
  const answer = (i: number, response: 'yes' | 'no') =>
    app.tickets.respond(inv(i).invitationId, members[i]!.participantId, response);
  return { members, groupId, ticketId, venue, inv, answer };
}

beforeEach(() => {
  matching = memoryMatchingWorld();
  world = matching.world;
  clock = new Date('2026-12-11T10:00:00Z');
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

describe('step 3: upcoming, current and past meetings', () => {
  it('scopes approved meetings by time: upcoming, now (started < 2 h ago), past', async () => {
    const soon = await meeting(3, '2026-12-11T11:00:00.000Z');
    const now = await meeting(3, '2026-12-11T09:00:00.000Z');
    const old = await meeting(3, '2026-12-11T07:59:00.000Z');
    const ids = async (scope: 'upcoming' | 'current' | 'past') =>
      (await app.tickets.listMeetings(scope)).map((t) => t.ticketId);
    expect(await ids('upcoming')).toEqual([soon.ticketId]);
    expect(await ids('current')).toEqual([now.ticketId]);
    expect(await ids('past')).toEqual([old.ticketId]);
    expect((await app.tickets.listApproved()).map((t) => t.ticketId).sort()).toEqual(
      [soon.ticketId, now.ticketId].sort(),
    );
    const [view] = await app.tickets.listMeetings('current');
    expect(view).toMatchObject({ status: 'approved', phase: 'current' });
  });

  it('shows city, time, venue, size, reason and attendance with names', async () => {
    const m = await meeting(4);
    await m.answer(0, 'yes');
    await m.answer(1, 'no');
    const [view] = await app.tickets.listMeetings('upcoming');
    expect(view).toMatchObject({
      ticketId: m.ticketId,
      status: 'approved',
      phase: 'upcoming',
      city: 'Madrid',
      slotDateTime: START,
      venueId: m.venue.venueId,
      venueName: m.venue.name,
      // U3 took the member who declined out of the group.
      memberCount: 3,
      reason: 'You share evenings',
      attendance: { accepted: 1, declined: 1, noAnswer: 2 },
    });
    expect(view!.attendees).toEqual(
      m.members.map((p, i) => ({
        participantId: p.participantId,
        name: p.name,
        response: i === 0 ? 'yes' : i === 1 ? 'no' : null,
        removed: false,
      })),
    );
    // Upcoming meetings carry what the approver may change them to (steps 5).
    expect(view!.venues.map((v) => v.venueId)).toContain(m.venue.venueId);
    expect(view!.slots).toEqual(['weekday-evening', 'weekend-morning']);
  });

  it('lists cancelled meetings under past, newest first', async () => {
    const a = await meeting(3);
    const b = await meeting(3, '2026-12-16T10:00:00.000Z');
    await a.answer(0, 'no');
    await b.answer(0, 'no');
    const past = await app.tickets.listMeetings('past');
    expect(past.map((t) => [t.ticketId, t.status])).toEqual([
      [b.ticketId, 'cancelled'],
      [a.ticketId, 'cancelled'],
    ]);
    expect(await app.tickets.listMeetings('upcoming')).toEqual([]);
  });

  it('GET /api/meetings?scope= is for the approver only', async () => {
    await meeting(3);
    const get = (query: string, cookie?: string) =>
      listMeetings(call(`/api/meetings${query}`, { cookie }));
    expect((await get('?scope=upcoming')).status).toBe(403);
    expect((await get('?scope=upcoming', await participantCookie())).status).toBe(403);
    const cookie = await approverCookie();
    const res = await get('?scope=upcoming', cookie);
    expect(res.status).toBe(200);
    expect(((await res.json()) as unknown[]).length).toBe(1);
    expect(await (await get('?scope=past', cookie)).json()).toEqual([]);
    const bad = await get('?scope=later', cookie);
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { field: string }).field).toBe('scope');
    expect((await get('', cookie)).status).toBe(400);
  });
});

describe('step 4: the approver cancels a meeting', () => {
  const cancel = (ticketId: string, cookie?: string, from?: string) =>
    cancelRoute(
      call(`/api/meetings/${ticketId}/cancel`, { method: 'POST', cookie, origin: from }),
      {
        params: Promise.resolve({ ticketId }),
      },
    );

  it('cancels ticket and group, re-pools the members, shows "cancelled" on S5 and S6', async () => {
    const m = await meeting(4);
    await m.answer(0, 'yes');
    await m.answer(1, 'no');
    expect(await app.tickets.cancelMeeting(m.ticketId)).toBe('cancelled');
    expect(world.tickets.find((t) => t.ticketId === m.ticketId)).toMatchObject({
      status: 'cancelled',
      cancelledBy: 'approver',
    });
    expect(world.groups.find((g) => g.groupId === m.groupId)!.status).toBe('cancelled');
    for (const i of [0, 2, 3]) {
      const id = m.members[i]!.participantId;
      expect(await matching.store.getPoolEntry(id)).toMatchObject({ status: 'waiting' });
      expect((await app.status.getStatus(id)).state).toBe('cancelled');
      expect((await app.tickets.getInvitation(m.inv(i).invitationId)).cancelled).toBe(true);
    }
    // The one who had already left just waits.
    expect((await app.status.getStatus(m.members[1]!.participantId)).state).toBe('waiting');
    expect(await app.tickets.listApproved()).toEqual([]);
    expect((await app.tickets.listMeetings('past')).map((t) => t.ticketId)).toEqual([m.ticketId]);
    // Idempotent: nothing more happens the second time.
    expect(await app.tickets.cancelMeeting(m.ticketId)).toBe('already_cancelled');
  });

  it('a pending ticket can be cancelled too; its members go back to the pool', async () => {
    const m = await meeting(3, START, { approve: false });
    expect(await app.tickets.cancelMeeting(m.ticketId)).toBe('cancelled');
    expect(await app.tickets.listPending()).toEqual([]);
    expect(world.groups.find((g) => g.groupId === m.groupId)!.status).toBe('cancelled');
    expect(await matching.store.getPoolEntry(m.members[0]!.participantId)).not.toBeNull();
  });

  it('refuses a meeting that is already over, and an unknown one', async () => {
    const m = await meeting(3, '2026-12-11T07:00:00.000Z');
    await expect(app.tickets.cancelMeeting(m.ticketId)).rejects.toMatchObject({
      field: 'ticketId',
    });
    await expect(app.tickets.cancelMeeting('missing')).rejects.toMatchObject({ code: 'not_found' });
  });

  it('POST /api/meetings/{ticketId}/cancel: approver only, same origin, idempotent', async () => {
    const m = await meeting(3);
    expect((await cancel(m.ticketId)).status).toBe(403);
    expect((await cancel(m.ticketId, await participantCookie())).status).toBe(403);
    const cookie = await approverCookie();
    expect((await cancel(m.ticketId, cookie, 'http://evil.test')).status).toBe(403);
    expect(await (await cancel(m.ticketId, cookie)).json()).toEqual({ status: 'cancelled' });
    expect(await (await cancel(m.ticketId, cookie)).json()).toEqual({
      status: 'already_cancelled',
    });
    expect((await cancel('missing', cookie)).status).toBe(404);
  });
});

describe('step 5: change venue or time, remove a member', () => {
  const venue = (city: 'Madrid' | 'Sevilla', pricePerPerson: number, name = 'Other') =>
    world.addVenue({ city, name, address: 'Calle 2', hostName: 'Pep', pricePerPerson });

  it('moves the meeting to another venue in the city within the cap; members see "updated"', async () => {
    const m = await meeting(3);
    await m.answer(0, 'yes');
    const next = await venue('Madrid', 10, 'Café Dos');
    expect(await app.tickets.changeVenue(m.ticketId, next.venueId)).toBe('changed');
    const view = await app.tickets.getInvitation(m.inv(0).invitationId);
    expect(view).toMatchObject({ venueName: 'Café Dos', updated: true });
    expect(await app.status.getStatus(m.members[0]!.participantId)).toEqual({
      state: 'updated',
      invitationId: m.inv(0).invitationId,
    });
    // "I'll be there" again confirms the new details.
    await m.answer(0, 'yes');
    expect((await app.status.getStatus(m.members[0]!.participantId)).state).toBe('invited');
    expect((await app.tickets.getInvitation(m.inv(0).invitationId)).updated).toBe(false);
    expect(await app.tickets.changeVenue(m.ticketId, next.venueId)).toBe('unchanged');
  });

  it('refuses a venue in another city, over the cap, or unknown', async () => {
    const m = await meeting(3);
    const far = await venue('Sevilla', 0);
    const dear = await venue('Madrid', 11);
    for (const v of [far.venueId, dear.venueId, 'nope']) {
      await expect(app.tickets.changeVenue(m.ticketId, v)).rejects.toMatchObject({
        field: 'venueId',
      });
    }
  });

  it('moves the meeting to a slot every remaining member shares, on the next such date', async () => {
    const m = await meeting(4);
    await m.answer(3, 'no');
    // The member who left is not asked: only the three who stay must share the slot.
    world.participants.get(m.members[3]!.participantId)!.freeSlots = ['weekday-evening'];
    expect(await app.tickets.changeTime(m.ticketId, 'weekend-morning')).toBe('changed');
    const group = world.groups.find((g) => g.groupId === m.groupId)!;
    expect(group).toMatchObject({
      sharedSlot: 'weekend-morning',
      slotDateTime: '2026-12-12T09:00:00.000Z',
    });
    const view = await app.tickets.getInvitation(m.inv(0).invitationId);
    expect(view).toMatchObject({ slotDateTime: '2026-12-12T09:00:00.000Z', updated: true });
    expect(await app.tickets.changeTime(m.ticketId, 'weekend-morning')).toBe('unchanged');
  });

  it("refuses a slot not every member shares, or one that overlaps a member's other meeting", async () => {
    const m = await meeting(3);
    await expect(app.tickets.changeTime(m.ticketId, 'weekday-morning')).rejects.toMatchObject({
      field: 'slot',
    });
    // Saturday 10:00 Madrid = 09:00Z; another meeting of member 0 at 10:00Z overlaps it.
    const other = await meeting(3, '2026-12-12T10:00:00.000Z');
    const g = world.groups.find((x) => x.groupId === other.groupId)!;
    g.memberIds.push(m.members[0]!.participantId);
    await expect(app.tickets.changeTime(m.ticketId, 'weekend-morning')).rejects.toMatchObject({
      field: 'slot',
    });
    // Exactly 2 hours later is fine.
    g.slotDateTime = '2026-12-12T11:00:00.000Z';
    expect(await app.tickets.changeTime(m.ticketId, 'weekend-morning')).toBe('changed');
  });

  it('fails loudly when U3 did not move the group', async () => {
    const m = await meeting(3);
    const { resetBus } = await import('@/lib/events');
    resetBus();
    await expect(app.tickets.changeTime(m.ticketId, 'weekend-morning')).rejects.toThrow(
      'not rescheduled',
    );
  });

  it('removing a member is a decline they cannot undo; below 3 the meeting is cancelled', async () => {
    const m = await meeting(4);
    const gone = m.members[1]!.participantId;
    expect(await app.tickets.removeMember(m.ticketId, gone)).toEqual({
      status: 'removed',
      meetingCancelled: false,
    });
    expect(world.groups[0]!.memberIds).not.toContain(gone);
    expect(await matching.store.getPoolEntry(gone)).toMatchObject({ status: 'waiting' });
    expect(await app.tickets.getInvitation(m.inv(1).invitationId)).toMatchObject({
      response: 'no',
      removed: true,
    });
    expect(await m.answer(1, 'yes')).toMatchObject({ outcome: 'refused', reason: 'removed' });
    expect(await app.tickets.removeMember(m.ticketId, gone)).toEqual({
      status: 'already_removed',
      meetingCancelled: false,
    });
    await expect(app.tickets.removeMember(m.ticketId, 'stranger')).rejects.toMatchObject({
      code: 'not_found',
    });
    const [view] = await app.tickets.listMeetings('upcoming');
    expect(view!.attendees!.find((a) => a.participantId === gone)).toMatchObject({
      removed: true,
      response: 'no',
    });
    expect(await app.tickets.removeMember(m.ticketId, m.members[2]!.participantId)).toEqual({
      status: 'removed',
      meetingCancelled: true,
    });
    expect(world.tickets[0]).toMatchObject({ status: 'cancelled', cancelledBy: 'too_few' });
  });

  it('a member who had declined can be removed too, without a second release', async () => {
    const m = await meeting(4);
    await m.answer(0, 'no');
    expect((await app.tickets.removeMember(m.ticketId, m.members[0]!.participantId)).status).toBe(
      'removed',
    );
    expect(await m.answer(0, 'yes')).toMatchObject({ reason: 'removed' });
  });

  it('changes only upcoming approved meetings', async () => {
    const started = await meeting(3, '2026-12-11T09:30:00.000Z');
    const v = await venue('Madrid', 0);
    await expect(app.tickets.changeVenue(started.ticketId, v.venueId)).rejects.toMatchObject({
      field: 'ticketId',
    });
    await expect(app.tickets.changeTime(started.ticketId, 'weekend-morning')).rejects.toMatchObject(
      { field: 'ticketId' },
    );
    await expect(
      app.tickets.removeMember(started.ticketId, started.members[0]!.participantId),
    ).rejects.toMatchObject({ field: 'ticketId' });
    const pending = await meeting(3, START, { approve: false });
    await expect(app.tickets.changeVenue(pending.ticketId, v.venueId)).rejects.toMatchObject({
      field: 'ticketId',
    });
    await expect(app.tickets.changeVenue('missing', v.venueId)).rejects.toMatchObject({
      code: 'not_found',
    });
  });

  it('routes: approver only, same origin, zod-checked bodies', async () => {
    const m = await meeting(4);
    const next = await venue('Madrid', 0, 'Tres');
    const params = { params: Promise.resolve({ ticketId: m.ticketId }) };
    const body = (path: string, b: unknown, cookie?: string, from?: string) =>
      call(`/api/meetings/${m.ticketId}/${path}`, {
        method: 'POST',
        body: b,
        cookie,
        origin: from,
      });
    const participant = await participantCookie();
    expect((await venueRoute(body('venue', { venueId: next.venueId }), params)).status).toBe(403);
    expect(
      (await venueRoute(body('venue', { venueId: next.venueId }, participant), params)).status,
    ).toBe(403);
    expect(
      (await timeRoute(body('time', { slot: 'weekend-morning' }, participant), params)).status,
    ).toBe(403);
    const cookie = await approverCookie();
    expect(
      (
        await venueRoute(
          body('venue', { venueId: next.venueId }, cookie, 'http://evil.test'),
          params,
        )
      ).status,
    ).toBe(403);
    expect((await venueRoute(body('venue', {}, cookie), params)).status).toBe(400);
    expect(
      await (await venueRoute(body('venue', { venueId: next.venueId }, cookie), params)).json(),
    ).toEqual({ status: 'changed' });
    expect((await timeRoute(body('time', { slot: 'tonight' }, cookie), params)).status).toBe(400);
    expect(
      await (await timeRoute(body('time', { slot: 'weekend-morning' }, cookie), params)).json(),
    ).toEqual({ status: 'changed' });
    const who = m.members[0]!.participantId;
    const remove = (cookie?: string) =>
      removeRoute(
        call(`/api/meetings/${m.ticketId}/members/${who}/remove`, { method: 'POST', cookie }),
        { params: Promise.resolve({ ticketId: m.ticketId, participantId: who }) },
      );
    expect((await remove(participant)).status).toBe(403);
    expect(await (await remove(cookie)).json()).toEqual({
      status: 'removed',
      meetingCancelled: false,
    });
  });
});

describe('step 6: the limits are checked again at approval', () => {
  /** Puts member `i` of a pending meeting into `count` other approved groups at these times. */
  function busy(memberId: string, times: string[]) {
    for (const slotDateTime of times) {
      world.groups.push({
        groupId: `busy-${world.groups.length + 1}`,
        city: 'Madrid',
        memberIds: [memberId],
        sharedSlot: 'weekday-morning',
        slotDateTime,
        budgetCap: 10,
        reason: 'r',
        status: 'approved',
        roundId: null,
        createdAt: new Date(),
      });
    }
  }

  it('removes a member who would overlap another meeting, approves the rest and says who', async () => {
    const m = await meeting(4, START, { approve: false });
    const clash = m.members[0]!;
    busy(clash.participantId, ['2026-12-15T17:00:00.000Z']);
    // Exactly 2 hours earlier does not clash.
    busy(m.members[1]!.participantId, ['2026-12-15T16:30:00.000Z']);
    const result = await app.tickets.approveMeeting(m.ticketId, m.venue.venueId);
    expect(result).toEqual({
      status: 'approved',
      removed: [{ participantId: clash.participantId, name: clash.name }],
    });
    expect(world.invitations.map((i) => i.participantId).sort()).toEqual(
      m.members
        .slice(1)
        .map((p) => p.participantId)
        .sort(),
    );
    expect(world.groups.find((g) => g.groupId === m.groupId)!.memberIds).not.toContain(
      clash.participantId,
    );
  });

  it('removes a member who already has 3 upcoming meetings', async () => {
    const m = await meeting(4, START, { approve: false });
    busy(m.members[2]!.participantId, [
      '2026-12-12T09:00:00.000Z',
      '2026-12-13T09:00:00.000Z',
      '2026-12-14T09:00:00.000Z',
    ]);
    const result = await app.tickets.approveMeeting(m.ticketId, m.venue.venueId);
    expect(result.removed.map((r) => r.participantId)).toEqual([m.members[2]!.participantId]);
    expect(await app.tickets.approve(m.ticketId, m.venue.venueId)).toBe('already_approved');
  });

  it('cancels instead when fewer than 3 would be left', async () => {
    const m = await meeting(3, START, { approve: false });
    busy(m.members[0]!.participantId, ['2026-12-15T18:00:00.000Z']);
    const result = await app.tickets.approveMeeting(m.ticketId, m.venue.venueId);
    expect(result).toMatchObject({ status: 'cancelled' });
    expect(world.invitations).toEqual([]);
    expect(world.tickets.find((t) => t.ticketId === m.ticketId)!.status).toBe('cancelled');
    expect(world.groups.find((g) => g.groupId === m.groupId)!.status).toBe('cancelled');
  });

  it('the approve route tells the approver who was left out', async () => {
    const m = await meeting(4, START, { approve: false });
    busy(m.members[3]!.participantId, ['2026-12-15T19:00:00.000Z']);
    const res = await approveRoute(
      call(`/api/meetings/tickets/${m.ticketId}/approve`, {
        method: 'POST',
        body: { venueId: m.venue.venueId },
        cookie: await approverCookie(),
      }),
      { params: Promise.resolve({ id: m.ticketId }) },
    );
    expect(await res.json()).toEqual({
      status: 'approved',
      removed: [{ participantId: m.members[3]!.participantId, name: m.members[3]!.name }],
    });
  });

  it('fails loudly when U3 did not take the member out of the group', async () => {
    const m = await meeting(4, START, { approve: false });
    busy(m.members[0]!.participantId, ['2026-12-15T18:00:00.000Z']);
    const { resetBus } = await import('@/lib/events');
    resetBus();
    await expect(app.tickets.approveMeeting(m.ticketId, m.venue.venueId)).rejects.toThrow(
      'still in the group',
    );
    expect(world.invitations).toEqual([]);
  });
});
