/** MatchingStore over Postgres (Prisma). Matching writes only matching_round, match_group, pool_entry. */
import type {
  MatchGroup as GroupRow,
  MatchingRound as RoundRow,
  PoolEntry as PoolRow,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import type { City, Slot } from '@/contracts/identity';
import { isUniqueViolation, withDb } from '@/lib/db';
import { MEETING_DURATION_MS } from '@/lib/meeting-time';
import { slotFromRow, slotToRow } from '@/modules/identity/repository';
import {
  withoutClosedPlusOnes,
  type MatchingStore,
  type PlusOne,
  type RoundCommit,
  type RoundCommitResult,
  type StartRoundInput,
} from './store';
import type {
  AttendedMeeting,
  GroupStatus,
  NotPlaced,
  PoolEntry,
  RoundRecord,
  RoundStatus,
  StoredGroup,
} from './types';

const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

/** A meeting that started at least MEETING_DURATION ago is over. */
const notEndedBy = (now: Date) => ({ gt: new Date(now.getTime() - MEETING_DURATION_MS) });

export function toStoredGroup(row: GroupRow): StoredGroup {
  return {
    groupId: row.groupId,
    city: row.city as City,
    memberIds: row.memberIds,
    sharedSlot: slotFromRow(row.sharedSlot),
    slotDateTime: row.slotDateTime.toISOString(),
    budgetCap: row.budgetCap,
    reason: row.reason,
    status: row.status,
    roundId: row.roundId,
  };
}

function toPoolEntry(row: PoolRow): PoolEntry {
  return {
    participantId: row.participantId,
    city: row.city as City,
    roundsMissed: row.roundsMissed,
    status: row.status,
  };
}

function toRound(row: RoundRow): RoundRecord {
  return {
    roundId: row.roundId,
    city: row.city as City,
    trigger: row.trigger,
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    report:
      row.status === 'finished'
        ? {
            eligible: row.eligible,
            placed: row.placed,
            notPlaced: row.notPlaced as unknown as NotPlaced[],
            usedFallback: row.usedFallback,
            batches: row.batches,
            fallbackBatches: row.fallbackBatches,
          }
        : null,
  };
}

export class PrismaMatchingStore implements MatchingStore {
  constructor(private readonly db: PrismaClient) {}

  async startRound(input: StartRoundInput): Promise<string | null> {
    return withDb(async () => {
      await this.db.matchingRound.updateMany({
        where: { city: input.city, status: 'running', startedAt: { lt: input.staleBefore } },
        data: { status: 'failed', finishedAt: input.now },
      });
      try {
        const row = await this.db.matchingRound.create({
          data: { city: input.city, trigger: input.trigger, startedAt: input.now },
          select: { roundId: true },
        });
        return row.roundId;
      } catch (error) {
        // matching_round_one_running_per_city: another round holds the city's lock.
        if (isUniqueViolation(error)) return null;
        throw error;
      }
    });
  }

  async commitRound(input: RoundCommit): Promise<RoundCommitResult> {
    return withDb(() =>
      this.db.$transaction(async (tx) => {
        // Lock every +1 target (in a fixed order) before writing anything. U4's approval takes the
        // same group lock, so a group whose ticket was approved or cancelled meanwhile is seen as
        // closed here and keeps its members and cap.
        const closed: PlusOne[] = [];
        const targets = [...new Set(input.plusOnes.map((p) => p.groupId))].sort();
        const open = new Set<string>();
        for (const groupId of targets) {
          const [row] = await tx.$queryRaw<Array<{ status: string }>>`
            SELECT status::text AS status FROM match_group WHERE group_id = ${groupId} FOR UPDATE`;
          if (row?.status !== 'pending') continue;
          // A join would see the ticket snapshot from before the lock wait.
          const ticket = await tx.meetingTicket.findUnique({
            where: { groupId },
            select: { status: true },
          });
          if (!ticket || ticket.status === 'pending') {
            open.add(groupId);
          }
        }
        for (const plusOne of input.plusOnes) if (!open.has(plusOne.groupId)) closed.push(plusOne);
        const commit = withoutClosedPlusOnes(input, closed);

        const created: StoredGroup[] = [];
        for (const group of commit.newGroups) {
          const row = await tx.matchGroup.create({
            data: {
              ...group,
              sharedSlot: slotToRow(group.sharedSlot),
              slotDateTime: new Date(group.slotDateTime),
            },
          });
          created.push(toStoredGroup(row));
        }
        for (const plusOne of commit.plusOnes) {
          await tx.matchGroup.update({
            where: { groupId: plusOne.groupId },
            data: { memberIds: { push: plusOne.participantId }, budgetCap: plusOne.budgetCap },
          });
        }
        await tx.poolEntry.deleteMany({ where: { participantId: { in: commit.placedIds } } });
        for (const { participantId, ...entry } of commit.missed) {
          await tx.poolEntry.upsert({
            where: { participantId },
            create: { participantId, ...entry },
            update: entry,
          });
        }
        await tx.matchingRound.update({
          where: { roundId: commit.roundId },
          data: {
            eligible: commit.report.eligible,
            placed: commit.report.placed,
            notPlaced: commit.report.notPlaced as unknown as Prisma.InputJsonValue,
            usedFallback: commit.report.usedFallback,
            batches: commit.report.batches,
            fallbackBatches: commit.report.fallbackBatches,
          },
        });
        return { groups: created, report: commit.report };
      }, TX_OPTIONS),
    );
  }

  private async endRound(roundId: string, status: RoundStatus, at: Date): Promise<void> {
    await withDb(() =>
      this.db.matchingRound.updateMany({
        where: { roundId, status: 'running' },
        data: { status, finishedAt: at },
      }),
    );
  }

  async requestRerun(city: City): Promise<boolean> {
    const { count } = await withDb(() =>
      this.db.matchingRound.updateMany({
        where: { city, status: 'running' },
        data: { rerunRequested: true },
      }),
    );
    return count > 0;
  }

  async rerunRequested(roundId: string): Promise<boolean> {
    const row = await withDb(() =>
      this.db.matchingRound.findUnique({ where: { roundId }, select: { rerunRequested: true } }),
    );
    return row?.rerunRequested ?? false;
  }

  finishRound(roundId: string, at: Date): Promise<void> {
    return this.endRound(roundId, 'finished', at);
  }

  failRound(roundId: string, at: Date): Promise<void> {
    return this.endRound(roundId, 'failed', at);
  }

  async cancelGroupsWithoutTicket(city: City): Promise<string[]> {
    return withDb(() =>
      this.db.$transaction(async (tx) => {
        const rows = await tx.matchGroup.findMany({
          where: { city, status: 'pending', ticket: { is: null } },
          select: { groupId: true, memberIds: true },
        });
        await tx.matchGroup.updateMany({
          where: { groupId: { in: rows.map((r) => r.groupId) }, status: 'pending' },
          data: { status: 'cancelled' },
        });
        return rows.flatMap((r) => r.memberIds);
      }, TX_OPTIONS),
    );
  }

  async groupedIds(city: City, now: Date): Promise<Set<string>> {
    const rows = await withDb(() =>
      this.db.matchGroup.findMany({
        where: { city, status: { in: ['pending', 'approved'] }, slotDateTime: notEndedBy(now) },
        select: { memberIds: true },
      }),
    );
    return new Set(rows.flatMap((r) => r.memberIds));
  }

  async liveGroups(now: Date): Promise<StoredGroup[]> {
    const rows = await withDb(() =>
      this.db.matchGroup.findMany({
        where: { status: { in: ['pending', 'approved'] }, slotDateTime: notEndedBy(now) },
      }),
    );
    return rows.map(toStoredGroup);
  }

  async listPendingGroups(city: City): Promise<StoredGroup[]> {
    const rows = await withDb(() =>
      this.db.matchGroup.findMany({
        where: { city, status: 'pending' },
        orderBy: { createdAt: 'asc' },
      }),
    );
    return rows.map(toStoredGroup);
  }

  async getGroup(groupId: string): Promise<StoredGroup | null> {
    const row = await withDb(() => this.db.matchGroup.findUnique({ where: { groupId } }));
    return row ? toStoredGroup(row) : null;
  }

  async setGroupStatus(
    groupId: string,
    from: GroupStatus[],
    to: GroupStatus,
  ): Promise<StoredGroup | null> {
    const { count } = await withDb(() =>
      this.db.matchGroup.updateMany({
        where: { groupId, status: { in: from } },
        data: { status: to },
      }),
    );
    return count === 0 ? null : this.getGroup(groupId);
  }

  async removeMember(groupId: string, participantId: string): Promise<void> {
    await withDb(
      () =>
        this.db
          .$executeRaw`UPDATE "match_group" SET "member_ids" = array_remove("member_ids", ${participantId}) WHERE "group_id" = ${groupId}`,
    );
  }

  async reschedule(groupId: string, sharedSlot: Slot, slotDateTime: string): Promise<void> {
    await withDb(() =>
      this.db.matchGroup.updateMany({
        where: { groupId, status: { in: ['pending', 'approved'] } },
        data: { sharedSlot: slotToRow(sharedSlot), slotDateTime: new Date(slotDateTime) },
      }),
    );
  }

  async addMember(groupId: string, participantId: string): Promise<void> {
    await withDb(
      () =>
        this.db
          .$executeRaw`UPDATE "match_group" SET "member_ids" = array_append("member_ids", ${participantId}) WHERE "group_id" = ${groupId} AND NOT (${participantId} = ANY("member_ids"))`,
    );
  }

  async listPool(city: City): Promise<PoolEntry[]> {
    const rows = await withDb(() => this.db.poolEntry.findMany({ where: { city } }));
    return rows.map(toPoolEntry);
  }

  async getPoolEntry(participantId: string): Promise<PoolEntry | null> {
    const row = await withDb(() => this.db.poolEntry.findUnique({ where: { participantId } }));
    return row ? toPoolEntry(row) : null;
  }

  async addToPool(participantIds: string[], city: City): Promise<void> {
    await withDb(() =>
      this.db.poolEntry.createMany({
        data: participantIds.map((participantId) => ({ participantId, city })),
        skipDuplicates: true,
      }),
    );
  }

  async returnToPool(participantIds: string[], city: City): Promise<void> {
    await withDb(() =>
      this.db.$transaction([
        this.db.poolEntry.deleteMany({ where: { participantId: { in: participantIds } } }),
        this.db.poolEntry.createMany({
          data: participantIds.map((participantId) => ({ participantId, city })),
          skipDuplicates: true,
        }),
      ]),
    );
  }

  async latestRound(city: City, status?: RoundStatus): Promise<RoundRecord | null> {
    const row = await withDb(() =>
      this.db.matchingRound.findFirst({
        where: { city, ...(status ? { status } : {}) },
        // round_id (cuid) breaks ties between rounds started in the same millisecond.
        orderBy: [{ startedAt: 'desc' }, { roundId: 'desc' }],
      }),
    );
    return row ? toRound(row) : null;
  }

  async meetingHistory(participantIds: string[]): Promise<AttendedMeeting[]> {
    if (participantIds.length === 0) return [];
    // Declined and removed invitations are stored as "no"; a null answer is still invited.
    const rows = await withDb(() =>
      this.db.invitation.findMany({
        where: {
          participantId: { in: participantIds },
          removedAt: null,
          OR: [{ response: null }, { response: 'yes' }],
          ticket: { status: 'approved' },
        },
        select: {
          ticketId: true,
          participantId: true,
          ticket: { select: { approvedAt: true, createdAt: true } },
        },
      }),
    );
    const meetings = new Map<string, AttendedMeeting>();
    for (const row of rows) {
      const meeting = meetings.get(row.ticketId) ?? {
        attendeeIds: [],
        approvedAt: (row.ticket.approvedAt ?? row.ticket.createdAt).toISOString(),
      };
      meeting.attendeeIds.push(row.participantId);
      meetings.set(row.ticketId, meeting);
    }
    return [...meetings.values()];
  }
}
