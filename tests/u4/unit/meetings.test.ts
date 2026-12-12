import { beforeEach, describe, expect, it } from 'vitest';
import type { EventMap } from '@/contracts/events';
import type { NotificationsPort } from '@/contracts/notifications';
import { NotFound, ValidationError } from '@/lib/errors';
import { resetBus, subscribe } from '@/lib/events';
import { MeetingsService } from '@/modules/meetings/service';
import { MemoryWorld } from '../../u1/fakes/memory-world';

let world: MemoryWorld;
let service: MeetingsService;
let sent: Array<Parameters<NotificationsPort['deliverInvitation']>[0]>;
let failNotifications: boolean;
const events: { approved: unknown[]; released: unknown[]; cancelled: unknown[] } = {
  approved: [],
  released: [],
  cancelled: [],
};

async function person(name: string, channel: 'app' | 'email' | 'agent' = 'app') {
  return world.addParticipant({
    name,
    email: `${name.toLowerCase()}@example.com`,
    city: 'Madrid',
    invitationChannel: channel,
  });
}

async function formedGroup(memberIds: string[], overrides: { budgetCap?: number } = {}) {
  const groupId = `g${world.groups.length + 1}`;
  world.groups.push({
    groupId,
    city: 'Madrid',
    memberIds,
    sharedSlot: 'weekday-evening',
    slotDateTime: '2026-12-15T18:30:00.000Z',
    budgetCap: overrides.budgetCap ?? 10,
    reason: 'You share evenings',
    status: 'pending',
    roundId: null,
    createdAt: new Date(),
  });
  const payload = {
    groupId,
    city: 'Madrid',
    memberIds,
    sharedSlot: 'weekday-evening',
    slotDateTime: '2026-12-15T18:30:00.000Z',
    budgetCap: overrides.budgetCap ?? 10,
    reason: 'You share evenings',
  } satisfies EventMap['group.formed'];
  await service.handleGroupFormed(payload);
  return groupId;
}

const people = async (n: number, channel?: 'app' | 'email' | 'agent') =>
  Promise.all(
    Array.from({ length: n }, (_, i) => person(`P${i}x${world.participants.size}`, channel)),
  );

async function approvedMeeting(size = 4, channel: 'app' | 'email' | 'agent' = 'app') {
  const members = await people(size, channel);
  const free = await world.addVenue({
    city: 'Madrid',
    name: 'Biblioteca',
    address: 'Atocha 10',
    hostName: 'Lucía',
    pricePerPerson: 0,
  });
  await formedGroup(members.map((m) => m.participantId));
  const [ticket] = await service.listPending();
  await service.approve(ticket!.ticketId, free.venueId);
  const invitation = (m: (typeof members)[number]) =>
    world.invitations.find((i) => i.participantId === m.participantId)!;
  return { members, ticketId: ticket!.ticketId, venue: free, invitation };
}

beforeEach(() => {
  resetBus();
  world = new MemoryWorld();
  sent = [];
  failNotifications = false;
  for (const key of Object.keys(events) as Array<keyof typeof events>) events[key] = [];
  subscribe('meeting.approved', (p) => void events.approved.push(p));
  subscribe('member.released', (p) => void events.released.push(p));
  subscribe('meeting.cancelled', (p) => void events.cancelled.push(p));
  service = new MeetingsService({
    store: world,
    identity: { getParticipant: async (id) => world.participants.get(id)! },
    notifications: {
      deliverInvitation: async (input) => {
        sent.push(input);
        if (failNotifications) throw new Error('smtp down');
        return { status: 'sent' };
      },
    },
    // Friday before the fixed 2026-12-15 meetings, so the tests do not expire.
    now: () => new Date('2026-12-11T10:00:00Z'),
  });
});

describe('tickets (US5.1)', () => {
  it('creates one pending ticket per formed group, idempotent by group id', async () => {
    const members = await people(3);
    const groupId = await formedGroup(members.map((m) => m.participantId));
    await service.handleGroupFormed({
      groupId,
      city: 'Madrid',
      memberIds: [],
      sharedSlot: 'weekday-evening',
      slotDateTime: '',
      budgetCap: 10,
      reason: '',
    });
    expect(world.tickets).toHaveLength(1);
  });

  it('lists oldest first with only the venues in the city at or under the cap', async () => {
    await world.addVenue({
      city: 'Madrid',
      name: 'Free',
      address: 'a',
      hostName: 'h',
      pricePerPerson: 0,
    });
    await world.addVenue({
      city: 'Madrid',
      name: 'Pricey',
      address: 'a',
      hostName: 'h',
      pricePerPerson: 30,
    });
    await world.addVenue({
      city: 'Sevilla',
      name: 'Elsewhere',
      address: 'a',
      hostName: 'h',
      pricePerPerson: 0,
    });
    const a = await formedGroup((await people(3)).map((p) => p.participantId));
    const b = await formedGroup(
      (await people(3)).map((p) => p.participantId),
      { budgetCap: 5 },
    );
    const list = await service.listPending();
    expect(list.map((t) => t.groupId)).toEqual([a, b]);
    expect(list[0]).toMatchObject({
      status: 'pending',
      memberCount: 3,
      budgetCap: 10,
      reason: 'You share evenings',
    });
    expect(list[0]!.venues.map((v) => v.name)).toEqual(['Free']);
  });
});

describe('approve (US5.2)', () => {
  it('rejects a venue over the budget cap or in another city', async () => {
    const pricey = await world.addVenue({
      city: 'Madrid',
      name: 'Pricey',
      address: 'a',
      hostName: 'h',
      pricePerPerson: 30,
    });
    const far = await world.addVenue({
      city: 'Sevilla',
      name: 'Far',
      address: 'a',
      hostName: 'h',
      pricePerPerson: 0,
    });
    await formedGroup((await people(3)).map((p) => p.participantId));
    const [ticket] = await service.listPending();
    await expect(service.approve(ticket!.ticketId, pricey.venueId)).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(service.approve(ticket!.ticketId, far.venueId)).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(service.approve(ticket!.ticketId, 'nope')).rejects.toBeInstanceOf(ValidationError);
    await expect(service.approve('missing', pricey.venueId)).rejects.toBeInstanceOf(NotFound);
    expect(world.invitations).toHaveLength(0);
  });

  it('a cancelled ticket, or one whose time has come, is closed: nothing is booked', async () => {
    const free = await world.addVenue({
      city: 'Madrid',
      name: 'Biblioteca',
      address: 'Atocha 10',
      hostName: 'Lucía',
      pricePerPerson: 0,
    });
    await formedGroup((await people(3)).map((p) => p.participantId));
    const [cancelled] = await service.listPending();
    expect(await service.cancelMeeting(cancelled!.ticketId)).toBe('cancelled');
    expect(await service.approve(cancelled!.ticketId, free.venueId)).toBe('closed');

    await formedGroup((await people(3)).map((p) => p.participantId));
    const [late] = await service.listPending();
    const atStart = new MeetingsService({
      store: world,
      identity: { getParticipant: async (id) => world.participants.get(id)! },
      notifications: { deliverInvitation: async () => ({ status: 'sent' }) },
      now: () => new Date('2026-12-15T18:30:00.000Z'),
    });
    expect(await atStart.approveMeeting(late!.ticketId, free.venueId)).toEqual({
      status: 'closed',
      removed: [],
    });
    expect(world.invitations).toHaveLength(0);
    expect(events.approved).toEqual([]);
    expect((await service.listPending()).map((t) => t.ticketId)).toEqual([late!.ticketId]);
  });

  it('approves once: one invitation per member, one event; pressing twice changes nothing', async () => {
    const { ticketId, venue } = await approvedMeeting(4);
    expect(world.invitations).toHaveLength(4);
    expect(events.approved).toEqual([{ ticketId, groupId: 'g1', venueId: venue.venueId }]);
    expect(await service.approve(ticketId, venue.venueId)).toBe('already_approved');
    expect(world.invitations).toHaveLength(4);
    expect(events.approved).toHaveLength(1);
    expect(await service.listPending()).toEqual([]);
  });

  it('asks Notifications only for members who chose email or agent; failures never block approval', async () => {
    failNotifications = true;
    const members = [
      await person('Em', 'email'),
      await person('Ag', 'agent'),
      await person('Ap', 'app'),
    ];
    const venue = await world.addVenue({
      city: 'Madrid',
      name: 'Free',
      address: 'a',
      hostName: 'h',
      pricePerPerson: 0,
    });
    await formedGroup(members.map((m) => m.participantId));
    const [ticket] = await service.listPending();
    expect(await service.approve(ticket!.ticketId, venue.venueId)).toBe('approved');
    expect(sent.map((s) => s.channel).sort()).toEqual(['agent', 'email']);
    expect(sent[0]!.content).toMatchObject({ venueName: 'Free', hostName: 'h' });
    // U4 hands its 3 s wait to U7 as a deadline, so U7's own reads count against it.
    expect(sent[0]!.deadline).toBeGreaterThan(Date.now());
    expect(sent[0]!.deadline).toBeLessThanOrEqual(Date.now() + 3_000);
    expect(world.invitations).toHaveLength(3);
  });
});

describe('invitation (US6.1)', () => {
  it('shows time, venue and host only, and never the other members', async () => {
    const { members, invitation } = await approvedMeeting(3);
    const view = await service.getInvitation(invitation(members[0]!).invitationId);
    expect(view).toMatchObject({
      venueName: 'Biblioteca',
      address: 'Atocha 10',
      hostName: 'Lucía',
      response: null,
      cancelled: false,
    });
    expect(JSON.stringify(view)).not.toContain(members[1]!.participantId);
    expect(JSON.stringify(view)).not.toContain(members[1]!.name);
    await expect(service.getInvitation('missing')).rejects.toBeInstanceOf(NotFound);
  });

  it('reports invited status to attendees', async () => {
    const { members, invitation } = await approvedMeeting(3);
    expect(await service.getStatus(members[0]!.participantId)).toEqual({
      state: 'invited',
      invitationId: invitation(members[0]!).invitationId,
    });
    expect(await service.getStatus('someone-else')).toBeNull();
  });
});

describe('respond (US7.1)', () => {
  it('records "I\'ll be there" once, idempotently, without events', async () => {
    const { members, invitation } = await approvedMeeting(4);
    const mine = invitation(members[0]!);
    const first = await service.respond(mine.invitationId, members[0]!.participantId, 'yes');
    const again = await service.respond(mine.invitationId, members[0]!.participantId, 'yes');
    expect(first).toEqual({ outcome: 'recorded', response: 'yes', meetingCancelled: false });
    expect(again.outcome).toBe('recorded');
    expect((await service.getInvitation(mine.invitationId))!.response).toBe('yes');
    expect(events.released).toEqual([]);
  });

  it('"Can\'t go" releases the member once and removes their invited status', async () => {
    const { members, ticketId, invitation } = await approvedMeeting(4);
    const leaver = members[0]!;
    const result = await service.respond(
      invitation(leaver).invitationId,
      leaver.participantId,
      'no',
    );
    expect(result).toEqual({ outcome: 'left', response: 'no', meetingCancelled: false });
    await service.respond(invitation(leaver).invitationId, leaver.participantId, 'no');
    expect(events.released).toEqual([
      { ticketId, groupId: 'g1', participantId: leaver.participantId, reason: 'declined' },
    ]);
    expect(await service.getStatus(leaver.participantId)).toBeNull();
    expect((await service.getStatus(members[1]!.participantId))?.state).toBe('invited');
    expect(events.cancelled).toEqual([]);
  });

  it('cancels the meeting when fewer than 3 remain and tells the remaining members', async () => {
    const { members, ticketId, invitation } = await approvedMeeting(3);
    const result = await service.respond(
      invitation(members[0]!).invitationId,
      members[0]!.participantId,
      'no',
    );
    expect(result).toEqual({ outcome: 'left', response: 'no', meetingCancelled: true });
    expect(events.cancelled).toEqual([
      {
        ticketId,
        groupId: 'g1',
        remainingMemberIds: [members[1]!.participantId, members[2]!.participantId],
      },
    ]);
    expect(await service.getStatus(members[1]!.participantId)).toEqual({ state: 'cancelled' });
    expect(await service.getStatus(members[0]!.participantId)).toBeNull();
    const view = await service.getInvitation(invitation(members[1]!).invitationId);
    expect(view!.cancelled).toBe(true);
    const late = await service.respond(
      invitation(members[1]!).invitationId,
      members[1]!.participantId,
      'yes',
    );
    expect(late).toEqual({ outcome: 'cancelled', response: null, meetingCancelled: true });
    expect(events.cancelled).toHaveLength(1);
  });

  it('cancels only once even if several decline afterwards', async () => {
    const { members, invitation } = await approvedMeeting(4);
    await service.respond(invitation(members[0]!).invitationId, members[0]!.participantId, 'no');
    await service.respond(invitation(members[1]!).invitationId, members[1]!.participantId, 'no');
    await service.respond(invitation(members[2]!).invitationId, members[2]!.participantId, 'no');
    expect(events.cancelled).toHaveLength(1);
  });

  it("another participant's invitation looks missing", async () => {
    const { members, invitation } = await approvedMeeting(3);
    await expect(
      service.respond(invitation(members[0]!).invitationId, members[1]!.participantId, 'yes'),
    ).rejects.toBeInstanceOf(NotFound);
  });

  it('counts accepted, declined and no answer for approved meetings (AC7.1.4)', async () => {
    const { members, invitation } = await approvedMeeting(5);
    await service.respond(invitation(members[0]!).invitationId, members[0]!.participantId, 'yes');
    await service.respond(invitation(members[1]!).invitationId, members[1]!.participantId, 'yes');
    await service.respond(invitation(members[2]!).invitationId, members[2]!.participantId, 'no');
    const [meeting] = await service.listApproved();
    expect(meeting).toMatchObject({
      status: 'approved',
      memberCount: 5,
      venueName: 'Biblioteca',
      attendance: { accepted: 2, declined: 1, noAnswer: 2 },
    });
  });
});

describe('answers are safe under concurrency (US7.1, NFR10)', () => {
  it('an answer can change before the start: yes -> no leaves, no -> yes rejoins (plan step 2)', async () => {
    const { members, invitation } = await approvedMeeting(5);
    const [a, b] = members;
    const yes = await service.respond(invitation(a!).invitationId, a!.participantId, 'yes');
    expect(yes).toEqual({ outcome: 'recorded', response: 'yes', meetingCancelled: false });
    const changed = await service.respond(invitation(a!).invitationId, a!.participantId, 'no');
    expect(changed).toEqual({ outcome: 'left', response: 'no', meetingCancelled: false });
    expect(events.released).toHaveLength(1);

    await service.respond(invitation(b!).invitationId, b!.participantId, 'no');
    const back = await service.respond(invitation(b!).invitationId, b!.participantId, 'yes');
    expect(back).toEqual({ outcome: 'recorded', response: 'yes', meetingCancelled: false });
    expect(events.released).toHaveLength(2);
  });

  it('a double-submitted "Can\'t go" releases the member only once', async () => {
    const { members, invitation } = await approvedMeeting(5);
    const leaver = members[0]!;
    const id = invitation(leaver).invitationId;
    await Promise.all([
      service.respond(id, leaver.participantId, 'no'),
      service.respond(id, leaver.participantId, 'no'),
    ]);
    expect(events.released).toHaveLength(1);
  });

  it('two simultaneous declines that drop the meeting below 3 cancel it exactly once', async () => {
    const { members, invitation } = await approvedMeeting(4);
    await Promise.all([
      service.respond(invitation(members[0]!).invitationId, members[0]!.participantId, 'no'),
      service.respond(invitation(members[1]!).invitationId, members[1]!.participantId, 'no'),
    ]);
    expect(events.released).toHaveLength(2);
    expect(events.cancelled).toHaveLength(1);
  });

  it('a "yes" racing a cancellation is not recorded and reports the cancellation', async () => {
    const { members, ticketId, invitation } = await approvedMeeting(3);
    const id = invitation(members[0]!).invitationId;
    // The meeting is cancelled right after respond() has read the invitation as open.
    const read = world.getInvitation.bind(world);
    let first = true;
    world.getInvitation = async (invitationId) => {
      const view = await read(invitationId);
      if (first) {
        first = false;
        await world.cancelTicket(ticketId);
      }
      return view;
    };
    expect(await service.respond(id, members[0]!.participantId, 'yes')).toEqual({
      outcome: 'cancelled',
      response: null,
      meetingCancelled: true,
    });
    expect(invitation(members[0]!).response).toBeNull();
  });

  it('two simultaneous approvals create one set of invitations and one event', async () => {
    const members = await people(4);
    const venue = await world.addVenue({
      city: 'Madrid',
      name: 'Free',
      address: 'a',
      hostName: 'h',
      pricePerPerson: 0,
    });
    await formedGroup(members.map((m) => m.participantId));
    const [ticket] = await service.listPending();
    const results = await Promise.all([
      service.approve(ticket!.ticketId, venue.venueId),
      service.approve(ticket!.ticketId, venue.venueId),
    ]);
    expect(results.sort()).toEqual(['already_approved', 'approved']);
    expect(world.invitations).toHaveLength(4);
    expect(events.approved).toHaveLength(1);
  });
});

describe('approve is fast even when a notification channel is slow (B6: < 5 s)', () => {
  it('stops waiting for a copy that takes too long and still approves', async () => {
    const members = await people(15, 'email');
    const venue = await world.addVenue({
      city: 'Madrid',
      name: 'Free',
      address: 'a',
      hostName: 'h',
      pricePerPerson: 0,
    });
    await formedGroup(members.map((m) => m.participantId));
    const slow = new MeetingsService({
      store: world,
      identity: { getParticipant: async (id) => world.participants.get(id)! },
      notifications: { deliverInvitation: () => new Promise(() => undefined) },
      notifyTimeoutMs: 20,
    });
    const [ticket] = await slow.listPending();
    const started = Date.now();
    expect(await slow.approve(ticket!.ticketId, venue.venueId)).toBe('approved');
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(world.invitations).toHaveLength(15);
  });
});
