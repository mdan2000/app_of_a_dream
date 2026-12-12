/**
 * Meetings plan step 2: confirm, then change your mind until the meeting starts.
 * yes -> no leaves (member.released; cancelled below 3); no -> yes rejoins while the meeting is
 * on and step 6 allows it (member.rejoined); after the start every change is refused.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventMap } from '@/contracts/events';
import { resetBus, subscribe } from '@/lib/events';
import { MeetingsService } from '@/modules/meetings/service';
import { MemoryWorld } from '../../u1/fakes/memory-world';

const START = '2026-12-15T18:30:00.000Z';
let world: MemoryWorld;
let clock: Date;
let service: MeetingsService;
let released: Array<EventMap['member.released']>;
let rejoined: Array<EventMap['member.rejoined']>;
let cancelled: Array<EventMap['meeting.cancelled']>;

async function people(n: number) {
  return Promise.all(
    Array.from({ length: n }, (_, i) =>
      world.addParticipant({
        name: `C${i}`,
        email: `c${i}-${world.participants.size}@example.com`,
        city: 'Madrid',
      }),
    ),
  );
}

function group(
  memberIds: string[],
  slotDateTime = START,
  status: 'pending' | 'approved' = 'pending',
) {
  const groupId = `g${world.groups.length + 1}`;
  world.groups.push({
    groupId,
    city: 'Madrid',
    memberIds: [...memberIds],
    sharedSlot: 'weekday-evening',
    slotDateTime,
    budgetCap: 10,
    reason: 'r',
    status,
    roundId: null,
    createdAt: new Date(),
  });
  return groupId;
}

async function approvedMeeting(size = 4) {
  const members = await people(size);
  const venue = await world.addVenue({
    city: 'Madrid',
    name: 'Biblioteca',
    address: 'Atocha 10',
    hostName: 'Lucía',
    pricePerPerson: 0,
  });
  const groupId = group(members.map((m) => m.participantId));
  await world.createTicketIfAbsent(groupId);
  const ticket = world.tickets.find((t) => t.groupId === groupId)!;
  await service.approve(ticket.ticketId, venue.venueId);
  const inv = (i: number) =>
    world.invitations.find(
      (x) => x.ticketId === ticket.ticketId && x.participantId === members[i]!.participantId,
    )!;
  const answer = (i: number, response: 'yes' | 'no') =>
    service.respond(inv(i).invitationId, members[i]!.participantId, response);
  return { members, groupId, ticketId: ticket.ticketId, inv, answer };
}

beforeEach(() => {
  resetBus();
  world = new MemoryWorld();
  clock = new Date('2026-12-11T10:00:00Z');
  released = [];
  rejoined = [];
  cancelled = [];
  subscribe('member.released', (p) => {
    released.push(p);
    // What U3 does: the member leaves the group.
    const g = world.groups.find((x) => x.groupId === p.groupId)!;
    g.memberIds = g.memberIds.filter((id) => id !== p.participantId);
  });
  subscribe('member.rejoined', (p) => {
    rejoined.push(p);
    const g = world.groups.find((x) => x.groupId === p.groupId)!;
    if (!g.memberIds.includes(p.participantId)) g.memberIds.push(p.participantId);
  });
  subscribe('meeting.cancelled', (p) => void cancelled.push(p));
  service = new MeetingsService({
    store: world,
    identity: { getParticipant: async (id) => world.participants.get(id)! },
    notifications: { deliverInvitation: async () => ({ status: 'sent' }) },
    now: () => clock,
  });
});

describe('yes, then no (leave)', () => {
  it('leaves with the same effects as a first "Can\'t go"', async () => {
    const m = await approvedMeeting(4);
    expect(await m.answer(0, 'yes')).toEqual({
      outcome: 'recorded',
      response: 'yes',
      meetingCancelled: false,
    });
    expect(await m.answer(0, 'no')).toEqual({
      outcome: 'left',
      response: 'no',
      meetingCancelled: false,
    });
    expect(released).toEqual([
      {
        ticketId: m.ticketId,
        groupId: m.groupId,
        participantId: m.members[0]!.participantId,
        reason: 'declined',
      },
    ]);
    expect(m.inv(0).response).toBe('no');
    expect(cancelled).toEqual([]);
  });

  it('cancels the meeting when fewer than 3 remain', async () => {
    const m = await approvedMeeting(3);
    await m.answer(1, 'yes');
    expect(await m.answer(1, 'no')).toEqual({
      outcome: 'left',
      response: 'no',
      meetingCancelled: true,
    });
    expect(cancelled).toHaveLength(1);
    expect(world.tickets[0]).toMatchObject({ status: 'cancelled', cancelledBy: 'too_few' });
  });
});

describe('no, then yes (rejoin)', () => {
  it('rejoins while the meeting is on: member.rejoined puts them back in the group', async () => {
    const m = await approvedMeeting(4);
    await m.answer(2, 'no');
    expect(world.groups[0]!.memberIds).not.toContain(m.members[2]!.participantId);
    expect(await m.answer(2, 'yes')).toEqual({
      outcome: 'recorded',
      response: 'yes',
      meetingCancelled: false,
    });
    expect(rejoined).toEqual([
      { ticketId: m.ticketId, groupId: m.groupId, participantId: m.members[2]!.participantId },
    ]);
    expect(world.groups[0]!.memberIds).toContain(m.members[2]!.participantId);
    expect((await service.listApproved())[0]!.attendance).toMatchObject({
      accepted: 1,
      declined: 0,
    });
  });

  it('cannot rejoin a meeting that was cancelled', async () => {
    const m = await approvedMeeting(3);
    await m.answer(0, 'no');
    expect(await m.answer(0, 'yes')).toEqual({
      outcome: 'left',
      response: 'no',
      meetingCancelled: true,
    });
    expect(rejoined).toEqual([]);
  });

  it('is refused when they already have 3 upcoming meetings', async () => {
    const m = await approvedMeeting(4);
    const me = m.members[3]!.participantId;
    await m.answer(3, 'no');
    for (const day of ['16', '17', '18']) group([me], `2026-12-${day}T10:00:00.000Z`);
    expect(await m.answer(3, 'yes')).toEqual({
      outcome: 'refused',
      reason: 'limit',
      response: 'no',
      meetingCancelled: false,
    });
    expect(m.inv(3).response).toBe('no');
    expect(rejoined).toEqual([]);
  });

  it('is refused when another of their meetings overlaps; exactly 2 hours apart is fine', async () => {
    const m = await approvedMeeting(4);
    const me = m.members[0]!.participantId;
    await m.answer(0, 'no');
    const clash = group([me], '2026-12-15T17:00:00.000Z', 'approved');
    expect((await m.answer(0, 'yes')).outcome).toBe('refused');
    expect((await m.answer(0, 'yes')) as { reason?: string }).toMatchObject({ reason: 'overlap' });
    world.groups.find((g) => g.groupId === clash)!.slotDateTime = '2026-12-15T16:30:00.000Z';
    expect((await m.answer(0, 'yes')).outcome).toBe('recorded');
  });

  it('two rejoins at once cannot both pass the 3-meeting limit', async () => {
    const members = await people(4);
    const ids = members.map((m) => m.participantId);
    const venue = await world.addVenue({
      city: 'Madrid',
      name: 'Biblioteca',
      address: 'Atocha 10',
      hostName: 'Lucía',
      pricePerPerson: 0,
    });
    const me = ids[0]!;
    const invitations: string[] = [];
    for (const slot of [START, '2026-12-16T18:30:00.000Z']) {
      const groupId = group(ids, slot);
      await world.createTicketIfAbsent(groupId);
      const ticket = world.tickets.find((t) => t.groupId === groupId)!;
      await service.approve(ticket.ticketId, venue.venueId);
      const inv = world.invitations.find(
        (x) => x.ticketId === ticket.ticketId && x.participantId === me,
      )!;
      await service.respond(inv.invitationId, me, 'no');
      invitations.push(inv.invitationId);
    }
    // Two more meetings: room for exactly one of the two rejoins.
    for (const day of ['17', '18']) group([me], `2026-12-${day}T10:00:00.000Z`);
    const results = await Promise.all(invitations.map((id) => service.respond(id, me, 'yes')));
    expect(results.map((r) => r.outcome).sort()).toEqual(['recorded', 'refused']);
    expect(results.find((r) => r.outcome === 'refused')).toMatchObject({ reason: 'limit' });
    expect(rejoined).toHaveLength(1);
  });

  it('cancelled groups do not count toward the limit', async () => {
    const m = await approvedMeeting(4);
    const me = m.members[0]!.participantId;
    await m.answer(0, 'no');
    for (const day of ['16', '17', '18']) {
      const id = group([me], `2026-12-${day}T10:00:00.000Z`);
      world.groups.find((g) => g.groupId === id)!.status = 'cancelled';
    }
    expect((await m.answer(0, 'yes')).outcome).toBe('recorded');
  });
});

describe('after the start', () => {
  it('refuses every change once the meeting has started', async () => {
    const m = await approvedMeeting(4);
    await m.answer(0, 'yes');
    await m.answer(1, 'no');
    clock = new Date(START);
    const started = { outcome: 'refused', reason: 'started', meetingCancelled: false };
    expect(await m.answer(0, 'no')).toEqual({ ...started, response: 'yes' });
    expect(await m.answer(1, 'yes')).toEqual({ ...started, response: 'no' });
    expect(await m.answer(2, 'yes')).toEqual({ ...started, response: null });
    expect(released).toHaveLength(1);
    const view = await service.getInvitation(m.inv(0).invitationId);
    expect(view.started).toBe(true);
  });

  it('S6 knows the meeting has not started yet', async () => {
    const m = await approvedMeeting(3);
    const view = await service.getInvitation(m.inv(0).invitationId);
    expect(view).toMatchObject({ started: false, updated: false, removed: false });
  });
});

describe('races', () => {
  it('a change that loses a race reports the answer that stands', async () => {
    const m = await approvedMeeting(4);
    await m.answer(0, 'yes');
    const id = m.inv(0).invitationId;
    // Another tab changes the answer right after this request read it.
    const read = world.getInvitation.bind(world);
    let first = true;
    world.getInvitation = async (invitationId) => {
      const view = await read(invitationId);
      if (first) {
        first = false;
        await world.recordResponse(id, 'no', 'yes');
      }
      return view;
    };
    expect(await service.respond(id, m.members[0]!.participantId, 'no')).toEqual({
      outcome: 'left',
      response: 'no',
      meetingCancelled: false,
    });
    expect(released).toEqual([]);
  });
});
