/**
 * MeetingsStore behaviour (tickets, invitations, answers), shared by the in-memory unit run
 * (tests/u4/unit/store-memory.test.ts) and the real-Postgres integration run
 * (tests/u4/integration/store.test.ts), so the Prisma SQL is held to the same rules as the fake.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { City, Participant } from '@/contracts/identity';
import type { Venue } from '@/contracts/venues';
import type { MeetingsStore } from '@/modules/meetings/types';

export interface MeetingsWorld {
  store: MeetingsStore;
  addParticipant(name: string): Promise<Participant>;
  addVenue(venue: Omit<Venue, 'venueId'>): Promise<Venue>;
  /** A pending group of the given members in Madrid (what U3 stores before group.formed). */
  addGroup(
    memberIds: string[],
    overrides?: {
      budgetCap?: number;
      city?: City;
      slotDateTime?: string;
      status?: 'pending' | 'approved' | 'cancelled';
    },
  ): Promise<string>;
  /** The participant edits their profile city (S2) after the meeting was booked. */
  moveParticipant(participantId: string, city: City): Promise<void>;
}

export function meetingsStoreBehaviour(makeWorld: () => MeetingsWorld | Promise<MeetingsWorld>) {
  let world: MeetingsWorld;
  let store: MeetingsStore;

  const venue = (city: City, name: string, pricePerPerson: number) =>
    world.addVenue({ city, name, address: `${name} 1`, hostName: 'Lola', pricePerPerson });

  async function pendingTicket(size = 4) {
    const members = await Promise.all(
      Array.from({ length: size }, (_, i) => world.addParticipant(`M${i}`)),
    );
    const groupId = await world.addGroup(members.map((m) => m.participantId));
    await store.createTicketIfAbsent(groupId);
    const [ticket] = (await store.listTickets('pending')).filter((t) => t.groupId === groupId);
    return { members, groupId, ticket: ticket! };
  }

  beforeEach(async () => {
    world = await makeWorld();
    store = world.store;
  });

  describe('tickets', () => {
    it('creates one pending ticket per group, however often it is asked', async () => {
      const { groupId, members, ticket } = await pendingTicket(4);
      await store.createTicketIfAbsent(groupId);
      expect(await store.listTickets('pending')).toHaveLength(1);
      expect(ticket).toMatchObject({
        groupId,
        status: 'pending',
        venueId: null,
        city: 'Madrid',
        budgetCap: 10,
      });
      expect([...ticket.memberIds].sort()).toEqual(members.map((m) => m.participantId).sort());
      expect(ticket.slotDateTime).toBe('2026-12-15T18:30:00.000Z');
      expect(await store.getTicket(ticket.ticketId)).toEqual(ticket);
      expect(await store.getTicket('missing')).toBeNull();
    });

    it('lists tickets by status, oldest first', async () => {
      const first = await pendingTicket(3);
      const second = await pendingTicket(3);
      const free = await venue('Madrid', 'Free', 0);
      expect((await store.listTickets('pending')).map((t) => t.ticketId)).toEqual([
        first.ticket.ticketId,
        second.ticket.ticketId,
      ]);
      await store.approveTicket(first.ticket.ticketId, free.venueId);
      expect((await store.listTickets('pending')).map((t) => t.ticketId)).toEqual([
        second.ticket.ticketId,
      ]);
      expect((await store.listTickets('approved')).map((t) => t.ticketId)).toEqual([
        first.ticket.ticketId,
      ]);
    });
  });

  describe('venues', () => {
    it('finds a venue by id and lists usable ones: the ticket city, at or under the cap, cheapest first', async () => {
      const dear = await venue('Madrid', 'Dear', 30);
      const free = await venue('Madrid', 'Free', 0);
      const mid = await venue('Madrid', 'Mid', 10);
      await venue('Sevilla', 'Elsewhere', 0);
      expect((await store.venuesFor('Madrid', 10)).map((v) => v.name)).toEqual(['Free', 'Mid']);
      expect((await store.venuesFor('Madrid', 0)).map((v) => v.venueId)).toEqual([free.venueId]);
      expect(await store.findVenue(dear.venueId)).toMatchObject({ name: 'Dear', city: 'Madrid' });
      expect(await store.findVenue(mid.venueId)).toMatchObject({ pricePerPerson: 10 });
      expect(await store.findVenue('missing')).toBeNull();
    });

    it("keeps a venue's place link (my-meetings plan step 1); none stays null", async () => {
      const linked = await world.addVenue({
        city: 'Madrid',
        name: 'Placed',
        address: 'Gran Vía 1',
        hostName: 'Lola',
        pricePerPerson: 0,
        mapUrl: 'https://maps.app.goo.gl/abc123',
      });
      const plain = await venue('Madrid', 'Plain', 0);
      expect(await store.findVenue(linked.venueId)).toMatchObject({
        mapUrl: 'https://maps.app.goo.gl/abc123',
      });
      expect((await store.findVenue(plain.venueId))!.mapUrl ?? null).toBeNull();
      const { ticket, members } = await pendingTicket(3);
      await store.approveTicket(ticket.ticketId, linked.venueId);
      const [first] = await store.invitationsForTicket(ticket.ticketId);
      expect(members.map((m) => m.participantId)).toContain(first!.participantId);
      expect((await store.getInvitation(first!.invitationId))!.venueMapUrl).toBe(
        'https://maps.app.goo.gl/abc123',
      );
    });
  });

  describe('approveTicket', () => {
    it('approves once and creates one invitation per member', async () => {
      const { ticket, members } = await pendingTicket(4);
      const free = await venue('Madrid', 'Free', 0);
      expect(await store.approveTicket(ticket.ticketId, free.venueId)).toBe(true);
      expect(await store.approveTicket(ticket.ticketId, free.venueId)).toBe(false);
      const invitations = await store.invitationsForTicket(ticket.ticketId);
      expect(invitations.map((i) => i.participantId).sort()).toEqual(
        members.map((m) => m.participantId).sort(),
      );
      expect(invitations.every((i) => i.response === null)).toBe(true);
      expect(await store.getTicket(ticket.ticketId)).toMatchObject({
        status: 'approved',
        venueId: free.venueId,
      });
    });

    it('two simultaneous approvals: exactly one wins and nobody is invited twice', async () => {
      const { ticket } = await pendingTicket(5);
      const free = await venue('Madrid', 'Free', 0);
      const results = await Promise.all([
        store.approveTicket(ticket.ticketId, free.venueId),
        store.approveTicket(ticket.ticketId, free.venueId),
      ]);
      expect(results.filter(Boolean)).toHaveLength(1);
      expect(await store.invitationsForTicket(ticket.ticketId)).toHaveLength(5);
    });
  });

  describe('invitations', () => {
    async function approved(size = 4) {
      const base = await pendingTicket(size);
      const free = await venue('Madrid', 'Biblioteca', 0);
      await store.approveTicket(base.ticket.ticketId, free.venueId);
      const invitations = await store.invitationsForTicket(base.ticket.ticketId);
      const of = (participantId: string) =>
        invitations.find((i) => i.participantId === participantId)!;
      return { ...base, venue: free, invitations, of };
    }

    it('shows when, where and host for the owner, with no other member in it', async () => {
      const { members, of, ticket, venue: v } = await approved(4);
      const view = await store.getInvitation(of(members[0]!.participantId).invitationId);
      expect(view).toEqual({
        invitationId: of(members[0]!.participantId).invitationId,
        ticketId: ticket.ticketId,
        participantId: members[0]!.participantId,
        slotDateTime: '2026-12-15T18:30:00.000Z',
        venueName: v.name,
        address: v.address,
        city: 'Madrid',
        hostName: v.hostName,
        pricePerPerson: 0,
        reason: 'You share evenings',
        response: null,
        respondedAt: null,
        updatedAt: null,
        removed: false,
        cancelled: false,
        venueMapUrl: null,
      });
      expect(JSON.stringify(view)).not.toContain(members[1]!.participantId);
      expect(await store.getInvitation('missing')).toBeNull();
    });

    it('keeps the booked venue city after the participant moves to another city', async () => {
      const { members, of } = await approved(3);
      await world.moveParticipant(members[0]!.participantId, 'Valencia');
      const view = await store.getInvitation(of(members[0]!.participantId).invitationId);
      expect(view!.city).toBe('Madrid');
    });

    it('keeps only the first answer, even when two arrive together', async () => {
      const { members, of } = await approved(4);
      const id = of(members[0]!.participantId).invitationId;
      const raced = await Promise.all([
        store.recordResponse(id, 'no'),
        store.recordResponse(id, 'no'),
      ]);
      expect(raced.filter(Boolean)).toHaveLength(1);
      expect(await store.recordResponse(id, 'yes')).toBe(false);
      expect((await store.getInvitation(id))!.response).toBe('no');
      const other = of(members[1]!.participantId).invitationId;
      expect(await store.recordResponse(other, 'yes')).toBe(true);
      expect((await store.getInvitation(other))!.response).toBe('yes');
    });

    it('records no answer once the meeting is cancelled', async () => {
      const { members, of, ticket } = await approved(3);
      const id = of(members[0]!.participantId).invitationId;
      await store.cancelTicket(ticket.ticketId);
      expect(await store.recordResponse(id, 'yes')).toBe(false);
      expect((await store.getInvitation(id))!.response).toBeNull();
    });

    it("lists a person's invitations, oldest first, with the ticket state and time", async () => {
      const { members, of, ticket } = await approved(3);
      const mine = of(members[0]!.participantId);
      expect(await store.invitationsOf(members[0]!.participantId)).toEqual([
        {
          invitationId: mine.invitationId,
          ticketId: ticket.ticketId,
          response: null,
          ticketStatus: 'approved',
          slotDateTime: '2026-12-15T18:30:00.000Z',
          respondedAt: null,
          updatedAt: null,
        },
      ]);
      expect(await store.cancelTicket(ticket.ticketId)).toBe(true);
      expect((await store.invitationsOf(members[0]!.participantId))[0]!.ticketStatus).toBe(
        'cancelled',
      );
      expect(await store.invitationsOf('nobody')).toEqual([]);
    });

    it('cancels an approved ticket once and shows it as cancelled on the invitation', async () => {
      const { members, of, ticket } = await approved(3);
      expect(await store.cancelTicket(ticket.ticketId)).toBe(true);
      expect(await store.cancelTicket(ticket.ticketId)).toBe(false);
      expect(
        (await store.getInvitation(of(members[1]!.participantId).invitationId))!.cancelled,
      ).toBe(true);
      expect(await store.listTickets('approved')).toEqual([]);
    });

    it('cannot cancel a ticket that is still pending', async () => {
      const { ticket } = await pendingTicket(3);
      expect(await store.cancelTicket(ticket.ticketId)).toBe(false);
    });
  });

  describe('changing an answer (meetings plan step 2)', () => {
    async function approved(size = 4) {
      const base = await pendingTicket(size);
      const free = await venue('Madrid', 'Biblioteca', 0);
      await store.approveTicket(base.ticket.ticketId, free.venueId);
      const invitations = await store.invitationsForTicket(base.ticket.ticketId);
      return { ...base, id: (i: number) => invitations[i]!.invitationId };
    }

    it('changes an answer only from the answer the caller read (compare-and-set)', async () => {
      const { id } = await approved(4);
      expect(await store.recordResponse(id(0), 'yes')).toBe(true);
      const first = (await store.getInvitation(id(0)))!;
      expect(first.respondedAt).toEqual(expect.any(String));
      expect(await store.recordResponse(id(0), 'no', null)).toBe(false);
      const raced = await Promise.all([
        store.recordResponse(id(0), 'no', 'yes'),
        store.recordResponse(id(0), 'no', 'yes'),
      ]);
      expect(raced.filter(Boolean)).toHaveLength(1);
      expect((await store.getInvitation(id(0)))!.response).toBe('no');
      expect(await store.recordResponse(id(0), 'yes', 'no')).toBe(true);
      expect((await store.getInvitation(id(0)))!.response).toBe('yes');
      // The same answer again only refreshes the time it was given.
      expect(await store.recordResponse(id(0), 'yes', 'yes')).toBe(true);
    });

    it('lists the live (pending or approved) groups each person is in', async () => {
      const { members, groupId } = await approved(3);
      const me = members[0]!.participantId;
      const other = await world.addGroup([me], {
        slotDateTime: '2026-12-16T10:00:00.000Z',
        status: 'approved',
      });
      await world.addGroup([me], { slotDateTime: '2026-12-17T10:00:00.000Z', status: 'cancelled' });
      const live = await store.liveGroupsOf([me]);
      expect(live.map((g) => g.groupId).sort()).toEqual([groupId, other].sort());
      expect(live.find((g) => g.groupId === other)).toEqual({
        groupId: other,
        memberIds: [me],
        slotDateTime: '2026-12-16T10:00:00.000Z',
      });
      expect(await store.liveGroupsOf([])).toEqual([]);
      expect(await store.liveGroupsOf(['nobody'])).toEqual([]);
    });
  });

  describe('cancelling (meetings plan step 4)', () => {
    it('the approver cancels a pending or an approved ticket, once, recording who', async () => {
      const pending = await pendingTicket(3);
      expect(await store.cancelTicket(pending.ticket.ticketId, 'approver')).toBe(true);
      expect(await store.cancelTicket(pending.ticket.ticketId, 'approver')).toBe(false);
      expect(await store.getTicket(pending.ticket.ticketId)).toMatchObject({
        status: 'cancelled',
        cancelledBy: 'approver',
      });
      const approved = await pendingTicket(3);
      const free = await venue('Madrid', 'Free', 0);
      await store.approveTicket(approved.ticket.ticketId, free.venueId);
      expect(await store.cancelTicket(approved.ticket.ticketId, 'approver')).toBe(true);
      expect((await store.listTickets('cancelled')).map((t) => t.ticketId).sort()).toEqual(
        [pending.ticket.ticketId, approved.ticket.ticketId].sort(),
      );
    });

    it('declines cancel an approved ticket as too_few', async () => {
      const { ticket } = await pendingTicket(3);
      expect((await store.getTicket(ticket.ticketId))!.cancelledBy).toBeNull();
      const free = await venue('Madrid', 'Free', 0);
      await store.approveTicket(ticket.ticketId, free.venueId);
      expect(await store.cancelTicket(ticket.ticketId)).toBe(true);
      expect((await store.getTicket(ticket.ticketId))!.cancelledBy).toBe('too_few');
    });
  });

  describe('changing a meeting (meetings plan step 5)', () => {
    async function approved(size = 3) {
      const base = await pendingTicket(size);
      const free = await venue('Madrid', 'Biblioteca', 0);
      await store.approveTicket(base.ticket.ticketId, free.venueId);
      const invitations = await store.invitationsForTicket(base.ticket.ticketId);
      return { ...base, id: (i: number) => invitations[i]!.invitationId };
    }

    it('changes the venue of an approved ticket and marks its invitations updated', async () => {
      const { ticket, id } = await approved();
      const other = await venue('Madrid', 'Otro', 5);
      expect(await store.changeVenue(ticket.ticketId, other.venueId)).toBe(true);
      const view = (await store.getInvitation(id(0)))!;
      expect(view.venueName).toBe('Otro');
      expect(view.updatedAt).toEqual(expect.any(String));
      const pending = await pendingTicket(3);
      expect(await store.changeVenue(pending.ticket.ticketId, other.venueId)).toBe(false);
    });

    it('marks every invitation of a ticket updated after it was answered', async () => {
      const { ticket, id } = await approved();
      await store.recordResponse(id(0), 'yes');
      await store.markUpdated(ticket.ticketId);
      const view = (await store.getInvitation(id(0)))!;
      expect(view.updatedAt! >= view.respondedAt!).toBe(true);
    });

    it('removes a member once: a "no" that cannot change', async () => {
      const { id } = await approved();
      expect(await store.removeInvitee(id(0))).toBe(true);
      expect(await store.removeInvitee(id(0))).toBe(false);
      expect(await store.getInvitation(id(0))).toMatchObject({ response: 'no', removed: true });
      expect(await store.recordResponse(id(0), 'yes', 'no')).toBe(false);
    });
  });

  describe('person lock', () => {
    const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    it('runs one task per person at a time, other people in parallel, and passes errors on', async () => {
      const order: string[] = [];
      const task = (label: string, ms: number) => async () => {
        order.push(`${label}:start`);
        await pause(ms);
        order.push(`${label}:end`);
        return label;
      };
      const results = await Promise.all([
        store.withParticipantLock('person-a', task('a1', 150)),
        store.withParticipantLock('person-a', task('a2', 10)),
        store.withParticipantLock('person-b', task('b', 10)),
      ]);
      expect(results).toEqual(['a1', 'a2', 'b']);
      // The two tasks of person a never overlap (either may get the lock first).
      const a = order.filter((step) => step.startsWith('a'));
      expect([a.slice(0, 2), a.slice(2)].map((pair) => pair[0]!.split(':')[0])).toEqual(
        [a.slice(0, 2), a.slice(2)].map((pair) => pair[1]!.split(':')[0]),
      );
      // Person b does not wait for person a's slow task.
      expect(order.indexOf('b:end')).toBeLessThan(order.indexOf('a1:end'));

      await expect(
        store.withParticipantLock('person-a', async () => {
          throw new Error('boom');
        }),
      ).rejects.toThrow('boom');
      expect(await store.withParticipantLock('person-a', async () => 'free again')).toBe(
        'free again',
      );
    });
  });
}
