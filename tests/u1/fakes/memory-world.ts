import { randomUUID } from 'node:crypto';
import type { City, Participant } from '@/contracts/identity';
import type { Venue } from '@/contracts/venues';
import { ValidationError } from '@/lib/errors';
import type { StoredGroup } from '@/modules/matching/types';
import type {
  InvitationAnswer,
  InvitationRecord,
  InvitationView,
  LatestInvitation,
  MeetingsStore,
  StoredTicket,
  TicketStatus,
} from '@/modules/meetings/types';
import { MemoryIdentityRepository } from './memory-identity-repo';

/** One match_group row (U3 owns the table; the ticket stub reads it). */
export type GroupRow = StoredGroup & { createdAt: Date };
interface TicketRow {
  ticketId: string;
  groupId: string;
  venueId: string | null;
  status: TicketStatus;
  createdAt: Date;
}
interface InvitationRow {
  invitationId: string;
  ticketId: string;
  participantId: string;
  response: InvitationAnswer | null;
  createdAt: Date;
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
    };
  }

  async getTicket(ticketId: string) {
    const ticket = this.tickets.find((t) => t.ticketId === ticketId);
    return ticket ? this.view(ticket) : null;
  }

  async listTickets(status: 'pending' | 'approved') {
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
      .map(({ invitationId, participantId, response }) => ({
        invitationId,
        participantId,
        response,
      }));
  }

  async latestInvitation(participantId: string): Promise<LatestInvitation | null> {
    const mine = this.invitations.filter((i) => i.participantId === participantId).at(-1);
    if (!mine) return null;
    const ticket = this.tickets.find((t) => t.ticketId === mine.ticketId)!;
    return {
      invitationId: mine.invitationId,
      response: mine.response,
      ticketStatus: ticket.status,
    };
  }

  async recordResponse(invitationId: string, response: InvitationAnswer) {
    const invitation = this.invitations.find((i) => i.invitationId === invitationId);
    if (!invitation || invitation.response !== null) return false;
    const ticket = this.tickets.find((t) => t.ticketId === invitation.ticketId);
    if (ticket?.status !== 'approved') return false;
    invitation.response = response;
    return true;
  }

  async cancelTicket(ticketId: string) {
    const ticket = this.tickets.find((t) => t.ticketId === ticketId);
    if (!ticket || ticket.status !== 'approved') return false;
    ticket.status = 'cancelled';
    return true;
  }

  async getInvitation(invitationId: string): Promise<InvitationView | null> {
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
      response: invitation.response,
      cancelled: ticket.status === 'cancelled',
    };
  }
}
