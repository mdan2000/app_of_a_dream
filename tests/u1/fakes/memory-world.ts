import { randomUUID } from 'node:crypto';
import type { City, Participant } from '@/contracts/identity';
import type { Venue } from '@/contracts/venues';
import type { NewGroup, RoundStubStore } from '@/stubs/round-stub';
import type { InvitationView, StoredTicket, TicketStubStore } from '@/stubs/ticket-stub';
import { MemoryIdentityRepository } from './memory-identity-repo';

interface GroupRow extends NewGroup {
  groupId: string;
}
interface TicketRow {
  ticketId: string;
  groupId: string;
  venueId: string | null;
  status: 'pending' | 'approved';
  createdAt: Date;
}
interface InvitationRow {
  invitationId: string;
  ticketId: string;
  participantId: string;
  createdAt: Date;
}

/** In-memory participants, groups, tickets, venues and invitations for fast unit runs. */
export class MemoryWorld
  extends MemoryIdentityRepository
  implements RoundStubStore, TicketStubStore
{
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

  // RoundStubStore
  async isGrouped(participantId: string) {
    return this.groups.some((g) => g.memberIds.includes(participantId));
  }

  async findSimulatedCandidates(city: City, excludeId: string) {
    const grouped = new Set(this.groups.flatMap((g) => g.memberIds));
    return [...this.participants.values()]
      .filter(
        (p) =>
          p.isSimulated &&
          p.city === city &&
          p.profileStatus === 'complete' &&
          p.participantId !== excludeId &&
          !grouped.has(p.participantId),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async createGroup(group: NewGroup) {
    const row = { ...group, groupId: randomUUID() };
    this.groups.push(row);
    return { groupId: row.groupId };
  }

  // TicketStubStore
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

  async listPendingTickets() {
    return this.tickets.filter((t) => t.status === 'pending').map((t) => this.view(t));
  }

  async findVenue(venueId: string) {
    return this.venues.find((v) => v.venueId === venueId) ?? null;
  }

  async venuesFor(city: City, budgetCap: number) {
    return this.venues
      .filter((v) => v.city === city && v.pricePerPerson <= budgetCap)
      .sort((a, b) => a.pricePerPerson - b.pricePerPerson);
  }

  async approveTicket(ticketId: string, venueId: string, memberIds: string[]) {
    const ticket = this.tickets.find((t) => t.ticketId === ticketId);
    if (!ticket || ticket.status !== 'pending') return false;
    ticket.status = 'approved';
    ticket.venueId = venueId;
    for (const participantId of memberIds) {
      this.invitations.push({
        invitationId: randomUUID(),
        ticketId,
        participantId,
        createdAt: new Date(),
      });
    }
    return true;
  }

  async latestInvitationId(participantId: string) {
    const mine = this.invitations.filter((i) => i.participantId === participantId);
    return mine.at(-1)?.invitationId ?? null;
  }

  async getInvitation(invitationId: string): Promise<InvitationView | null> {
    const invitation = this.invitations.find((i) => i.invitationId === invitationId);
    if (!invitation) return null;
    const ticket = this.tickets.find((t) => t.ticketId === invitation.ticketId)!;
    const group = this.groups.find((g) => g.groupId === ticket.groupId)!;
    const venue = this.venues.find((v) => v.venueId === ticket.venueId)!;
    return {
      invitationId,
      participantId: invitation.participantId,
      slotDateTime: group.slotDateTime,
      venueName: venue.name,
      address: venue.address,
      hostName: venue.hostName,
    };
  }
}
