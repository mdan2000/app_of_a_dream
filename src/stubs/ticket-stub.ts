/**
 * SKELETON STUB (W3 steps 3-4) — replaced by U4 Meetings. One pending ticket per formed group,
 * approve with a seeded venue, then one in-app invitation per member.
 */
import type { PrismaClient } from '@prisma/client';
import type { EventContext, EventMap } from '@/contracts/events';
import type { City } from '@/contracts/identity';
import type { Status, StatusProvider } from '@/contracts/status';
import type { Venue } from '@/contracts/venues';
import { withDb } from '@/lib/db';
import { NotFound, ValidationError } from '@/lib/errors';
import { publish } from '@/lib/events';
import { log } from '@/lib/log';

export interface StoredTicket {
  ticketId: string;
  groupId: string;
  status: 'pending' | 'approved';
  city: City;
  memberIds: string[];
  slotDateTime: string;
  budgetCap: number;
  reason: string;
}

/** C8 TicketView as the bare skeleton S7 needs it. */
export interface TicketView {
  ticketId: string;
  groupId: string;
  status: 'pending' | 'approved';
  city: City;
  memberCount: number;
  slotDateTime: string;
  budgetCap: number;
  reason: string;
  venues: Venue[];
}

export interface InvitationView {
  invitationId: string;
  participantId: string;
  slotDateTime: string;
  venueName: string;
  address: string;
  hostName: string;
}

export interface TicketStubStore {
  createTicketIfAbsent(groupId: string): Promise<void>;
  getTicket(ticketId: string): Promise<StoredTicket | null>;
  listPendingTickets(): Promise<StoredTicket[]>;
  findVenue(venueId: string): Promise<Venue | null>;
  venuesFor(city: City, budgetCap: number): Promise<Venue[]>;
  /** Atomically pending -> approved plus invitations; false when it was not pending. */
  approveTicket(ticketId: string, venueId: string, memberIds: string[]): Promise<boolean>;
  latestInvitationId(participantId: string): Promise<string | null>;
  getInvitation(invitationId: string): Promise<InvitationView | null>;
}

export type ApproveResult = 'approved' | 'already_approved';

export class TicketStub implements StatusProvider {
  constructor(private readonly deps: { store: TicketStubStore }) {}

  /** Subscribed to `group.formed`; idempotent by groupId. */
  async handleGroupFormed(payload: EventMap['group.formed']): Promise<void> {
    await this.deps.store.createTicketIfAbsent(payload.groupId);
  }

  async listPending(): Promise<TicketView[]> {
    const tickets = await this.deps.store.listPendingTickets();
    return Promise.all(
      tickets.map(async (t) => ({
        ticketId: t.ticketId,
        groupId: t.groupId,
        status: t.status,
        city: t.city,
        memberCount: t.memberIds.length,
        slotDateTime: t.slotDateTime,
        budgetCap: t.budgetCap,
        reason: t.reason,
        venues: await this.deps.store.venuesFor(t.city, t.budgetCap),
      })),
    );
  }

  async approve(ticketId: string, venueId: string, ctx: EventContext = {}): Promise<ApproveResult> {
    const ticket = await this.deps.store.getTicket(ticketId);
    if (!ticket) throw new NotFound('Ticket not found');
    if (ticket.status === 'approved') return 'already_approved';
    const venue = await this.deps.store.findVenue(venueId);
    if (!venue || venue.city !== ticket.city) {
      throw new ValidationError('venueId', 'Choose a venue in the ticket city');
    }
    const changed = await this.deps.store.approveTicket(ticketId, venueId, ticket.memberIds);
    if (!changed) return 'already_approved';
    log.info('ticket_stub.approved', { requestId: ctx.requestId, detail: { ticketId, venueId } });
    await publish('meeting.approved', { ticketId, groupId: ticket.groupId, venueId }, ctx);
    return 'approved';
  }

  /** StatusProvider for `invited` (U4 replaces it with invited/cancelled). */
  async getStatus(participantId: string): Promise<Status | null> {
    const invitationId = await this.deps.store.latestInvitationId(participantId);
    return invitationId ? { state: 'invited', invitationId } : null;
  }

  async getInvitation(invitationId: string): Promise<InvitationView> {
    const invitation = await this.deps.store.getInvitation(invitationId);
    if (!invitation) throw new NotFound('Invitation not found');
    return invitation;
  }
}

export class PrismaTicketStubStore implements TicketStubStore {
  constructor(private readonly db: PrismaClient) {}

  async createTicketIfAbsent(groupId: string): Promise<void> {
    await withDb(async () => {
      const existing = await this.db.meetingTicket.findFirst({ where: { groupId } });
      if (!existing) await this.db.meetingTicket.create({ data: { groupId } });
    });
  }

  private toStored(row: {
    ticketId: string;
    groupId: string;
    status: 'pending' | 'approved';
    group: {
      city: City | 'Other';
      memberIds: string[];
      slotDateTime: Date;
      budgetCap: number;
      reason: string;
    };
  }): StoredTicket {
    return {
      ticketId: row.ticketId,
      groupId: row.groupId,
      status: row.status,
      city: row.group.city as City,
      memberIds: row.group.memberIds,
      slotDateTime: row.group.slotDateTime.toISOString(),
      budgetCap: row.group.budgetCap,
      reason: row.group.reason,
    };
  }

  async getTicket(ticketId: string): Promise<StoredTicket | null> {
    const row = await withDb(() =>
      this.db.meetingTicket.findUnique({ where: { ticketId }, include: { group: true } }),
    );
    return row ? this.toStored(row) : null;
  }

  async listPendingTickets(): Promise<StoredTicket[]> {
    const rows = await withDb(() =>
      this.db.meetingTicket.findMany({
        where: { status: 'pending' },
        include: { group: true },
        orderBy: { createdAt: 'asc' },
      }),
    );
    return rows.map((r) => this.toStored(r));
  }

  async findVenue(venueId: string): Promise<Venue | null> {
    const row = await withDb(() => this.db.venue.findUnique({ where: { venueId } }));
    return row ? ({ ...row, city: row.city as City } satisfies Venue) : null;
  }

  async venuesFor(city: City, budgetCap: number): Promise<Venue[]> {
    const rows = await withDb(() =>
      this.db.venue.findMany({
        where: { city, pricePerPerson: { lte: budgetCap } },
        orderBy: { pricePerPerson: 'asc' },
      }),
    );
    return rows.map((r) => ({ ...r, city: r.city as City }));
  }

  async approveTicket(ticketId: string, venueId: string, memberIds: string[]): Promise<boolean> {
    return withDb(() =>
      this.db.$transaction(async (tx) => {
        const { count } = await tx.meetingTicket.updateMany({
          where: { ticketId, status: 'pending' },
          data: { status: 'approved', venueId, approvedAt: new Date() },
        });
        if (count === 0) return false;
        await tx.invitation.createMany({
          data: memberIds.map((participantId) => ({ ticketId, participantId })),
          skipDuplicates: true,
        });
        return true;
      }),
    );
  }

  async latestInvitationId(participantId: string): Promise<string | null> {
    const row = await withDb(() =>
      this.db.invitation.findFirst({
        where: { participantId },
        orderBy: { createdAt: 'desc' },
        select: { invitationId: true },
      }),
    );
    return row?.invitationId ?? null;
  }

  async getInvitation(invitationId: string): Promise<InvitationView | null> {
    const row = await withDb(() =>
      this.db.invitation.findUnique({
        where: { invitationId },
        include: { ticket: { include: { group: true, venue: true } } },
      }),
    );
    if (!row || !row.ticket.venue) return null;
    return {
      invitationId: row.invitationId,
      participantId: row.participantId,
      slotDateTime: row.ticket.group.slotDateTime.toISOString(),
      venueName: row.ticket.venue.name,
      address: row.ticket.venue.address,
      hostName: row.ticket.venue.hostName,
    };
  }
}
