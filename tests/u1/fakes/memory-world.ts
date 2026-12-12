import { randomUUID } from 'node:crypto';
import type { City, Participant } from '@/contracts/identity';
import type { Venue } from '@/contracts/venues';
import { ValidationError } from '@/lib/errors';
import type { StoredGroup } from '@/modules/matching/types';
import type {
  CancelledBy,
  InvitationAnswer,
  InvitationRecord,
  LiveGroup,
  MeetingsStore,
  ParticipantInvitation,
  StoredInvitation,
  StoredTicket,
  TicketStatus,
} from '@/modules/meetings/types';
import { MemoryIdentityRepository } from './memory-identity-repo';

/** One match_group row (U3 owns the table; the ticket stub reads it). */
export type GroupRow = StoredGroup & { createdAt: Date };
export interface TicketRow {
  ticketId: string;
  groupId: string;
  venueId: string | null;
  status: TicketStatus;
  createdAt: Date;
  approvedAt?: Date;
  cancelledAt?: Date;
  cancelledBy?: CancelledBy;
}
export interface InvitationRow {
  invitationId: string;
  ticketId: string;
  participantId: string;
  response: InvitationAnswer | null;
  createdAt: Date;
  respondedAt?: Date;
  updatedAt?: Date;
  removedAt?: Date;
}

/**
 * In-memory participants, groups, tickets, venues and invitations for fast unit runs.
 * U3's MemoryMatchingStore (tests/u3/fakes) writes `groups`; the ticket stub reads them.
 */
export class MemoryWorld extends MemoryIdentityRepository implements MeetingsStore {
  readonly groups: GroupRow[] = [];
  readonly tickets: TicketRow[] = [];
  readonly venues: Venue[] = [];
  readonly invitations: InvitationRow[] = [];

  async addParticipant(fields: Partial<Participant> & { name: string; email: string }) {
    const created = await this.createParticipant(fields);
    const { participantId: _id, ...rest } = fields;
    const full = { ...created, ...rest, email: created.email };
    this.participants.set(created.participantId, full);
    return full;
  }

  async addVenue(venue: Omit<Venue, 'venueId'>) {
    const row = { ...venue, venueId: randomUUID() };
    this.venues.push(row);
    return row;
  }

  // MeetingsStore
  async createTicketIfAbsent(groupId: string) {
    if (this.tickets.some((t) => t.groupId === groupId)) return;
    this.tickets.push({
      ticketId: randomUUID(),
      groupId,
      venueId: null,
      status: 'pending',
      createdAt: new Date(),
    });
  }

  private view(ticket: TicketRow): StoredTicket {
    const group = this.groups.find((g) => g.groupId === ticket.groupId)!;
    return {
      ticketId: ticket.ticketId,
      groupId: ticket.groupId,
      status: ticket.status,
      venueId: ticket.venueId,
      city: group.city,
      memberIds: group.memberIds,
      slotDateTime: group.slotDateTime,
      budgetCap: group.budgetCap,
      reason: group.reason,
      cancelledBy: ticket.cancelledBy ?? null,
    };
  }

  async getTicket(ticketId: string) {
    const ticket = this.tickets.find((t) => t.ticketId === ticketId);
    return ticket ? this.view(ticket) : null;
  }

  async listTickets(status: TicketStatus) {
    return this.tickets.filter((t) => t.status === status).map((t) => this.view(t));
  }

  async findVenue(venueId: string) {
    return this.venues.find((v) => v.venueId === venueId) ?? null;
  }

  async venuesFor(city: City, budgetCap: number) {
    return this.venues
      .filter((v) => v.city === city && v.pricePerPerson <= budgetCap)
      .sort((a, b) => a.pricePerPerson - b.pricePerPerson);
  }

  async approveTicket(ticketId: string, venueId: string) {
    const ticket = this.tickets.find((t) => t.ticketId === ticketId);
    if (!ticket || ticket.status !== 'pending') return false;
    // Same rule as Postgres: judged on the group as it is now, not as the caller read it.
    const group = this.groups.find((g) => g.groupId === ticket.groupId)!;
    const venue = this.venues.find((v) => v.venueId === venueId);
    if (!venue || venue.city !== group.city || venue.pricePerPerson > group.budgetCap) {
      throw new ValidationError('venueId', 'Choose a venue in the ticket city within the budget');
    }
    ticket.status = 'approved';
    ticket.venueId = venueId;
    ticket.approvedAt = new Date();
    for (const participantId of group.memberIds) {
      this.invitations.push({
        invitationId: randomUUID(),
        ticketId,
        participantId,
        response: null,
        createdAt: new Date(),
      });
    }
    return true;
  }

  async invitationsForTicket(ticketId: string): Promise<InvitationRecord[]> {
    return this.invitations
      .filter((i) => i.ticketId === ticketId)
      .map(({ invitationId, participantId, response, removedAt }) => ({
        invitationId,
        participantId,
        response,
        removed: removedAt !== undefined,
      }));
  }

  async invitationsOf(participantId: string): Promise<ParticipantInvitation[]> {
    return this.invitations
      .filter((i) => i.participantId === participantId)
      .map((i) => {
        const ticket = this.tickets.find((t) => t.ticketId === i.ticketId)!;
        const group = this.groups.find((g) => g.groupId === ticket.groupId)!;
        return {
          invitationId: i.invitationId,
          ticketId: i.ticketId,
          response: i.response,
          ticketStatus: ticket.status,
          slotDateTime: group.slotDateTime,
          respondedAt: i.respondedAt?.toISOString() ?? null,
          updatedAt: i.updatedAt?.toISOString() ?? null,
        };
      });
  }

  async recordResponse(
    invitationId: string,
    response: InvitationAnswer,
    expected: InvitationAnswer | null = null,
  ) {
    const invitation = this.invitations.find((i) => i.invitationId === invitationId);
    if (!invitation || invitation.response !== expected || invitation.removedAt) return false;
    const ticket = this.tickets.find((t) => t.ticketId === invitation.ticketId);
    if (ticket?.status !== 'approved') return false;
    invitation.response = response;
    // Strictly later than any earlier change, even within the same millisecond.
    invitation.respondedAt = new Date(
      Math.max(Date.now(), (invitation.updatedAt?.getTime() ?? 0) + 1),
    );
    return true;
  }

  async cancelTicket(ticketId: string, by: CancelledBy = 'too_few') {
    const ticket = this.tickets.find((t) => t.ticketId === ticketId);
    const from: TicketStatus[] = by === 'approver' ? ['pending', 'approved'] : ['approved'];
    if (!ticket || !from.includes(ticket.status)) return false;
    ticket.status = 'cancelled';
    ticket.cancelledAt = new Date();
    ticket.cancelledBy = by;
    return true;
  }

  async liveGroupsOf(participantIds: string[]): Promise<LiveGroup[]> {
    return this.groups
      .filter(
        (g) => g.status !== 'cancelled' && g.memberIds.some((id) => participantIds.includes(id)),
      )
      .map((g) => ({
        groupId: g.groupId,
        memberIds: [...g.memberIds],
        slotDateTime: g.slotDateTime,
      }));
  }

  async getInvitation(invitationId: string): Promise<StoredInvitation | null> {
    const invitation = this.invitations.find((i) => i.invitationId === invitationId);
    if (!invitation) return null;
    const ticket = this.tickets.find((t) => t.ticketId === invitation.ticketId)!;
    const group = this.groups.find((g) => g.groupId === ticket.groupId)!;
    const venue = this.venues.find((v) => v.venueId === ticket.venueId)!;
    return {
      invitationId,
      ticketId: ticket.ticketId,
      participantId: invitation.participantId,
      slotDateTime: group.slotDateTime,
      venueName: venue.name,
      address: venue.address,
      city: venue.city,
      hostName: venue.hostName,
      pricePerPerson: venue.pricePerPerson,
      reason: group.reason,
      response: invitation.response,
      respondedAt: invitation.respondedAt?.toISOString() ?? null,
      updatedAt: invitation.updatedAt?.toISOString() ?? null,
      removed: invitation.removedAt !== undefined,
      cancelled: ticket.status === 'cancelled',
      venueMapUrl: venue.mapUrl ?? null,
    };
  }

  async changeVenue(ticketId: string, venueId: string) {
    const ticket = this.tickets.find((t) => t.ticketId === ticketId);
    if (ticket?.status !== 'approved') return false;
    ticket.venueId = venueId;
    await this.markUpdated(ticketId);
    return true;
  }

  async markUpdated(ticketId: string) {
    for (const i of this.invitations.filter((x) => x.ticketId === ticketId)) {
      // Strictly later than the last answer, even within the same millisecond.
      i.updatedAt = new Date(Math.max(Date.now(), (i.respondedAt?.getTime() ?? 0) + 1));
    }
  }

  async removeInvitee(invitationId: string) {
    const invitation = this.invitations.find((i) => i.invitationId === invitationId);
    if (!invitation || invitation.removedAt) return false;
    const ticket = this.tickets.find((t) => t.ticketId === invitation.ticketId);
    if (ticket?.status !== 'approved') return false;
    invitation.response = 'no';
    invitation.respondedAt = invitation.removedAt = new Date();
    return true;
  }

  private readonly personLocks = new Map<string, Promise<unknown>>();

  async withParticipantLock<T>(participantId: string, task: () => Promise<T>): Promise<T> {
    const before = this.personLocks.get(participantId) ?? Promise.resolve();
    const run = before.then(task, task);
    const settled = run.catch(() => undefined);
    this.personLocks.set(participantId, settled);
    try {
      return await run;
    } finally {
      if (this.personLocks.get(participantId) === settled) this.personLocks.delete(participantId);
    }
  }
}
