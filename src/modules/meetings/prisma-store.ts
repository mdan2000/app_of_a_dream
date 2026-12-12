import type { PrismaClient } from '@prisma/client';
import type { City } from '@/contracts/identity';
import type { Venue } from '@/contracts/venues';
import { withDb } from '@/lib/db';
import { ValidationError } from '@/lib/errors';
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
} from './types';

type TicketRow = {
  ticketId: string;
  groupId: string;
  venueId: string | null;
  status: 'pending' | 'approved' | 'cancelled';
  cancelledBy: CancelledBy | null;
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
    // One INSERT ... ON CONFLICT DO NOTHING against the unique group_id index: concurrent
    // `group.formed` deliveries cannot both insert (a read-then-create could).
    await withDb(() =>
      this.db.meetingTicket.createMany({ data: [{ groupId }], skipDuplicates: true }),
    );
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
      cancelledBy: row.cancelledBy,
    };
  }

  async getTicket(ticketId: string): Promise<StoredTicket | null> {
    const row = await withDb(() =>
      this.db.meetingTicket.findUnique({ where: { ticketId }, include: { group: true } }),
    );
    return row ? this.toStored(row) : null;
  }

  async listTickets(status: TicketStatus): Promise<StoredTicket[]> {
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

  async approveTicket(ticketId: string, venueId: string): Promise<boolean> {
    return withDb(() =>
      this.db.$transaction(async (tx) => {
        // Lock the group row first (U3's +1 takes the same lock in commitRound), so members and
        // budget cannot change between this check and the invitations below.
        const [group] = await tx.$queryRaw<
          Array<{ city: string; member_ids: string[]; budget_cap: number }>
        >`SELECT g."city"::text AS city, g."member_ids", g."budget_cap"
          FROM "match_group" g JOIN "meeting_ticket" t ON t."group_id" = g."group_id"
          WHERE t."ticket_id" = ${ticketId}
          FOR UPDATE OF g`;
        if (!group) return false;
        const ticket = await tx.meetingTicket.findUnique({
          where: { ticketId },
          select: { status: true },
        });
        if (ticket?.status !== 'pending') return false;
        const venue = await tx.venue.findUnique({ where: { venueId } });
        if (!venue || venue.city !== group.city || venue.pricePerPerson > group.budget_cap) {
          throw new ValidationError(
            'venueId',
            'Choose a venue in the ticket city within the budget',
          );
        }
        const { count } = await tx.meetingTicket.updateMany({
          where: { ticketId, status: 'pending' },
          data: { status: 'approved', venueId, approvedAt: new Date() },
        });
        if (count === 0) return false;
        await tx.invitation.createMany({
          data: group.member_ids.map((participantId) => ({ ticketId, participantId })),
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
        select: { invitationId: true, participantId: true, response: true, removedAt: true },
      }),
    );
    return rows.map(({ removedAt, ...row }) => ({ ...row, removed: removedAt !== null }));
  }

  async getInvitation(invitationId: string): Promise<StoredInvitation | null> {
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
      city: row.ticket.venue.city as City,
      hostName: row.ticket.venue.hostName,
      pricePerPerson: row.ticket.venue.pricePerPerson,
      reason: row.ticket.group.reason,
      response: row.response,
      respondedAt: row.respondedAt?.toISOString() ?? null,
      updatedAt: row.updatedAt?.toISOString() ?? null,
      removed: row.removedAt !== null,
      cancelled: row.ticket.status === 'cancelled',
      venueMapUrl: row.ticket.venue.mapUrl,
    };
  }

  async invitationsOf(participantId: string): Promise<ParticipantInvitation[]> {
    const rows = await withDb(() =>
      this.db.invitation.findMany({
        where: { participantId },
        orderBy: { createdAt: 'asc' },
        include: {
          ticket: { select: { status: true, group: { select: { slotDateTime: true } } } },
        },
      }),
    );
    return rows.map((row) => ({
      invitationId: row.invitationId,
      ticketId: row.ticketId,
      response: row.response,
      ticketStatus: row.ticket.status,
      slotDateTime: row.ticket.group.slotDateTime.toISOString(),
      respondedAt: row.respondedAt?.toISOString() ?? null,
      updatedAt: row.updatedAt?.toISOString() ?? null,
    }));
  }

  async recordResponse(
    invitationId: string,
    response: InvitationAnswer,
    expected: InvitationAnswer | null = null,
  ): Promise<boolean> {
    // Compare-and-set on the answer the caller read: of two racing changes only one lands. The
    // ticket filter keeps an answer from landing on a meeting cancelled after the caller read it.
    const { count } = await withDb(() =>
      this.db.invitation.updateMany({
        where: {
          invitationId,
          response: expected,
          removedAt: null,
          ticket: { status: 'approved' },
        },
        data: { response, respondedAt: new Date() },
      }),
    );
    return count > 0;
  }

  async cancelTicket(ticketId: string, by: CancelledBy = 'too_few'): Promise<boolean> {
    const from: TicketStatus[] = by === 'approver' ? ['pending', 'approved'] : ['approved'];
    const { count } = await withDb(() =>
      this.db.meetingTicket.updateMany({
        where: { ticketId, status: { in: from } },
        data: { status: 'cancelled', cancelledAt: new Date(), cancelledBy: by },
      }),
    );
    return count > 0;
  }

  async liveGroupsOf(participantIds: string[]): Promise<LiveGroup[]> {
    if (participantIds.length === 0) return [];
    const rows = await withDb(() =>
      this.db.matchGroup.findMany({
        where: { status: { in: ['pending', 'approved'] }, memberIds: { hasSome: participantIds } },
        select: { groupId: true, memberIds: true, slotDateTime: true },
      }),
    );
    return rows.map((r) => ({ ...r, slotDateTime: r.slotDateTime.toISOString() }));
  }

  async changeVenue(ticketId: string, venueId: string): Promise<boolean> {
    return withDb(() =>
      this.db.$transaction(async (tx) => {
        const { count } = await tx.meetingTicket.updateMany({
          where: { ticketId, status: 'approved' },
          data: { venueId },
        });
        if (count === 0) return false;
        await tx.invitation.updateMany({ where: { ticketId }, data: { updatedAt: new Date() } });
        return true;
      }),
    );
  }

  async markUpdated(ticketId: string): Promise<void> {
    await withDb(() =>
      this.db.invitation.updateMany({ where: { ticketId }, data: { updatedAt: new Date() } }),
    );
  }

  async removeInvitee(invitationId: string): Promise<boolean> {
    const now = new Date();
    const { count } = await withDb(() =>
      this.db.invitation.updateMany({
        where: { invitationId, removedAt: null, ticket: { status: 'approved' } },
        data: { response: 'no', respondedAt: now, removedAt: now },
      }),
    );
    return count > 0;
  }

  async withParticipantLock<T>(participantId: string, task: () => Promise<T>): Promise<T> {
    // A transaction-scoped advisory lock: released on commit or rollback, also behind the Neon
    // pooler. `task` runs on other pooled connections while this one holds the lock.
    return withDb(() =>
      this.db.$transaction(
        async (tx) => {
          const key = `meetings:person:${participantId}`;
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${key}))`;
          return task();
        },
        { maxWait: 10_000, timeout: 30_000 },
      ),
    );
  }
}
