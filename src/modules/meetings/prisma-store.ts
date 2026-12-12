import type { PrismaClient } from '@prisma/client';
import type { City } from '@/contracts/identity';
import type { Venue } from '@/contracts/venues';
import { withDb } from '@/lib/db';
import type {
  InvitationAnswer,
  InvitationRecord,
  InvitationView,
  LatestInvitation,
  MeetingsStore,
  StoredTicket,
} from './types';

type TicketRow = {
  ticketId: string;
  groupId: string;
  venueId: string | null;
  status: 'pending' | 'approved' | 'cancelled';
  group: {
    city: City | 'Other';
    memberIds: string[];
    slotDateTime: Date;
    budgetCap: number;
    reason: string;
  };
};

const toVenue = (row: { city: City | 'Other' } & Omit<Venue, 'city'>): Venue => ({
  ...row,
  city: row.city as City,
});

export class PrismaMeetingsStore implements MeetingsStore {
  constructor(private readonly db: PrismaClient) {}

  async createTicketIfAbsent(groupId: string): Promise<void> {
    await withDb(async () => {
      const existing = await this.db.meetingTicket.findFirst({ where: { groupId } });
      if (!existing) await this.db.meetingTicket.create({ data: { groupId } });
    });
  }

  private toStored(row: TicketRow): StoredTicket {
    return {
      ticketId: row.ticketId,
      groupId: row.groupId,
      status: row.status,
      venueId: row.venueId,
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

  async listTickets(status: 'pending' | 'approved'): Promise<StoredTicket[]> {
    const rows = await withDb(() =>
      this.db.meetingTicket.findMany({
        where: { status },
        include: { group: true },
        orderBy: { createdAt: 'asc' },
      }),
    );
    return rows.map((r) => this.toStored(r));
  }

  async findVenue(venueId: string): Promise<Venue | null> {
    const row = await withDb(() => this.db.venue.findUnique({ where: { venueId } }));
    return row ? toVenue(row) : null;
  }

  async venuesFor(city: City, budgetCap: number): Promise<Venue[]> {
    const rows = await withDb(() =>
      this.db.venue.findMany({
        where: { city, pricePerPerson: { lte: budgetCap } },
        orderBy: { pricePerPerson: 'asc' },
      }),
    );
    return rows.map(toVenue);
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

  async invitationsForTicket(ticketId: string): Promise<InvitationRecord[]> {
    const rows = await withDb(() =>
      this.db.invitation.findMany({
        where: { ticketId },
        orderBy: { createdAt: 'asc' },
        select: { invitationId: true, participantId: true, response: true },
      }),
    );
    return rows;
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
      ticketId: row.ticketId,
      participantId: row.participantId,
      slotDateTime: row.ticket.group.slotDateTime.toISOString(),
      venueName: row.ticket.venue.name,
      address: row.ticket.venue.address,
      hostName: row.ticket.venue.hostName,
      response: row.response,
      cancelled: row.ticket.status === 'cancelled',
    };
  }

  async latestInvitation(participantId: string): Promise<LatestInvitation | null> {
    const row = await withDb(() =>
      this.db.invitation.findFirst({
        where: { participantId },
        orderBy: { createdAt: 'desc' },
        include: { ticket: { select: { status: true } } },
      }),
    );
    return row
      ? {
          invitationId: row.invitationId,
          response: row.response,
          ticketStatus: row.ticket.status,
        }
      : null;
  }

  async recordResponse(invitationId: string, response: InvitationAnswer): Promise<boolean> {
    // `response: null` makes the first answer win when two requests race.
    const { count } = await withDb(() =>
      this.db.invitation.updateMany({
        where: { invitationId, response: null },
        data: { response, respondedAt: new Date() },
      }),
    );
    return count > 0;
  }

  async cancelTicket(ticketId: string): Promise<boolean> {
    const { count } = await withDb(() =>
      this.db.meetingTicket.updateMany({
        where: { ticketId, status: 'approved' },
        data: { status: 'cancelled' },
      }),
    );
    return count > 0;
  }
}
