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
  addGroup(memberIds: string[], overrides?: { budgetCap?: number; city?: City }): Promise<string>;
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
      await store.approveTicket(first.ticket.ticketId, free.venueId, first.ticket.memberIds);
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
  });

  describe('approveTicket', () => {
    it('approves once and creates one invitation per member', async () => {
      const { ticket, members } = await pendingTicket(4);
      const free = await venue('Madrid', 'Free', 0);
      expect(await store.approveTicket(ticket.ticketId, free.venueId, ticket.memberIds)).toBe(true);
      expect(await store.approveTicket(ticket.ticketId, free.venueId, ticket.memberIds)).toBe(
        false,
      );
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
        store.approveTicket(ticket.ticketId, free.venueId, ticket.memberIds),
        store.approveTicket(ticket.ticketId, free.venueId, ticket.memberIds),
      ]);
      expect(results.filter(Boolean)).toHaveLength(1);
      expect(await store.invitationsForTicket(ticket.ticketId)).toHaveLength(5);
    });
  });

  describe('invitations', () => {
    async function approved(size = 4) {
      const base = await pendingTicket(size);
      const free = await venue('Madrid', 'Biblioteca', 0);
      await store.approveTicket(base.ticket.ticketId, free.venueId, base.ticket.memberIds);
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
        response: null,
        cancelled: false,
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

    it('reports the latest invitation of a person with the ticket state', async () => {
      const { members, of, ticket } = await approved(3);
      const mine = of(members[0]!.participantId);
      expect(await store.latestInvitation(members[0]!.participantId)).toEqual({
        invitationId: mine.invitationId,
        response: null,
        ticketStatus: 'approved',
      });
      expect(await store.cancelTicket(ticket.ticketId)).toBe(true);
      expect((await store.latestInvitation(members[0]!.participantId))!.ticketStatus).toBe(
        'cancelled',
      );
      expect(await store.latestInvitation('nobody')).toBeNull();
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
}
