import { randomUUID } from 'node:crypto';
import type { City, Slot } from '@/contracts/identity';
import type { Venue, VenueLookup } from '@/contracts/venues';
import { NotFound } from '@/lib/errors';
import { meetingPhase } from '@/lib/meeting-time';
import {
  withoutClosedPlusOnes,
  type MatchingStore,
  type RoundCommit,
  type StartRoundInput,
} from '@/modules/matching/store';
import type {
  AttendedMeeting,
  GroupStatus,
  PoolEntry,
  RoundRecord,
  RoundStatus,
  StoredGroup,
} from '@/modules/matching/types';
import type { GroupRow, InvitationRow, TicketRow } from '../../u1/fakes/memory-world';

/** In-memory MatchingStore over a shared group list (the U1 MemoryWorld's, so tickets see it). */
export class MemoryMatchingStore implements MatchingStore {
  readonly rounds: RoundRecord[] = [];
  readonly pool = new Map<string, PoolEntry>();
  private clock = 0;

  constructor(
    private readonly world: {
      groups: GroupRow[];
      /** True when the group has a ticket (pending or approved). */
      hasTicket: (groupId: string) => boolean;
      /** The group's ticket status, null without a ticket (U4 approval closes the group). */
      ticketStatus?: (groupId: string) => string | null;
      /** U4's tickets and invitations, for the meeting history (fairness plan step 1). */
      tickets?: readonly TicketRow[];
      invitations?: readonly InvitationRow[];
    },
  ) {}

  private view(row: GroupRow): StoredGroup {
    const { createdAt: _c, ...group } = row;
    return { ...group, memberIds: [...group.memberIds] };
  }

  async startRound(input: StartRoundInput) {
    for (const round of this.rounds) {
      if (
        round.city === input.city &&
        round.status === 'running' &&
        new Date(round.startedAt) < input.staleBefore
      ) {
        round.status = 'failed';
        round.finishedAt = input.now.toISOString();
      }
    }
    if (this.rounds.some((r) => r.city === input.city && r.status === 'running')) return null;
    const round: RoundRecord = {
      roundId: randomUUID(),
      city: input.city,
      trigger: input.trigger,
      status: 'running',
      startedAt: input.now.toISOString(),
      finishedAt: null,
      report: null,
    };
    this.rounds.push(round);
    return round.roundId;
  }

  async commitRound(input: RoundCommit) {
    const closed = input.plusOnes.filter((p) => {
      const row = this.world.groups.find((g) => g.groupId === p.groupId);
      const ticket = this.world.ticketStatus?.(p.groupId) ?? null;
      return !row || row.status !== 'pending' || (ticket !== null && ticket !== 'pending');
    });
    const commit = withoutClosedPlusOnes(input, closed);
    const created: StoredGroup[] = [];
    for (const group of commit.newGroups) {
      this.clock += 1;
      const row: GroupRow = {
        ...group,
        groupId: randomUUID(),
        status: 'pending',
        createdAt: new Date(this.clock),
      };
      this.world.groups.push(row);
      created.push(this.view(row));
    }
    for (const plusOne of commit.plusOnes) {
      const row = this.world.groups.find((g) => g.groupId === plusOne.groupId)!;
      row.memberIds = [...row.memberIds, plusOne.participantId];
      row.budgetCap = plusOne.budgetCap;
    }
    for (const id of commit.placedIds) this.pool.delete(id);
    for (const entry of commit.missed) this.pool.set(entry.participantId, { ...entry });
    this.rounds.find((r) => r.roundId === commit.roundId)!.report = structuredClone(commit.report);
    return { groups: created, report: commit.report };
  }

  private end(roundId: string, status: RoundStatus, at: Date) {
    const round = this.rounds.find((r) => r.roundId === roundId);
    if (round && round.status === 'running') {
      round.status = status;
      round.finishedAt = at.toISOString();
    }
  }

  readonly reruns = new Set<string>();

  async requestRerun(city: City) {
    const running = this.rounds.find((r) => r.city === city && r.status === 'running');
    if (running) this.reruns.add(running.roundId);
    return Boolean(running);
  }

  async rerunRequested(roundId: string) {
    return this.reruns.has(roundId);
  }

  async finishRound(roundId: string, at: Date) {
    this.end(roundId, 'finished', at);
  }

  async failRound(roundId: string, at: Date) {
    this.end(roundId, 'failed', at);
  }

  async cancelGroupsWithoutTicket(city: City) {
    const out: string[] = [];
    for (const row of this.world.groups) {
      if (row.city === city && row.status === 'pending' && !this.world.hasTicket(row.groupId)) {
        row.status = 'cancelled';
        out.push(...row.memberIds);
      }
    }
    return out;
  }

  async groupedIds(city: City, now: Date) {
    return new Set(
      this.world.groups
        .filter((g) => g.city === city && g.status !== 'cancelled' && notOver(g, now))
        .flatMap((g) => g.memberIds),
    );
  }

  async liveGroups(now: Date) {
    return this.world.groups
      .filter((g) => g.status !== 'cancelled' && notOver(g, now))
      .map((g) => this.view(g));
  }

  async listPendingGroups(city: City) {
    return this.world.groups
      .filter((g) => g.city === city && g.status === 'pending')
      .map((g) => this.view(g));
  }

  async getGroup(groupId: string) {
    const row = this.world.groups.find((g) => g.groupId === groupId);
    return row ? this.view(row) : null;
  }

  async setGroupStatus(groupId: string, from: GroupStatus[], to: GroupStatus) {
    const row = this.world.groups.find((g) => g.groupId === groupId);
    if (!row || !from.includes(row.status)) return null;
    row.status = to;
    return this.view(row);
  }

  async removeMember(groupId: string, participantId: string) {
    const row = this.world.groups.find((g) => g.groupId === groupId);
    if (row) row.memberIds = row.memberIds.filter((id) => id !== participantId);
  }

  async reschedule(groupId: string, sharedSlot: Slot, slotDateTime: string) {
    const row = this.world.groups.find((g) => g.groupId === groupId);
    if (row && row.status !== 'cancelled') Object.assign(row, { sharedSlot, slotDateTime });
  }

  async addMember(groupId: string, participantId: string) {
    const row = this.world.groups.find((g) => g.groupId === groupId);
    if (row && !row.memberIds.includes(participantId)) {
      row.memberIds = [...row.memberIds, participantId];
    }
  }

  async listPool(city: City) {
    return [...this.pool.values()].filter((e) => e.city === city).map((e) => ({ ...e }));
  }

  async getPoolEntry(participantId: string) {
    const entry = this.pool.get(participantId);
    return entry ? { ...entry } : null;
  }

  async addToPool(participantIds: string[], city: City) {
    for (const participantId of participantIds) {
      if (!this.pool.has(participantId)) {
        this.pool.set(participantId, { participantId, city, roundsMissed: 0, status: 'waiting' });
      }
    }
  }

  async returnToPool(participantIds: string[], city: City) {
    for (const participantId of participantIds) {
      this.pool.set(participantId, { participantId, city, roundsMissed: 0, status: 'waiting' });
    }
  }

  async latestRound(city: City, status?: RoundStatus) {
    const found = this.rounds
      .filter((r) => r.city === city && (status === undefined || r.status === status))
      .at(-1);
    if (!found) return null;
    // Like the Prisma store: the report is read back once the round has finished.
    return {
      ...structuredClone(found),
      report: found.status === 'finished' ? structuredClone(found.report) : null,
    };
  }

  async meetingHistory(participantIds: string[]) {
    const asked = new Set(participantIds);
    const out: AttendedMeeting[] = [];
    for (const ticket of this.world.tickets ?? []) {
      if (ticket.status !== 'approved') continue;
      const attendeeIds = (this.world.invitations ?? [])
        .filter((i) => i.ticketId === ticket.ticketId && asked.has(i.participantId))
        .filter((i) => i.response !== 'no' && !i.removedAt)
        .map((i) => i.participantId);
      if (attendeeIds.length === 0) continue;
      out.push({
        attendeeIds,
        approvedAt: (ticket.approvedAt ?? ticket.createdAt).toISOString(),
      });
    }
    return out;
  }
}

/** In-memory VenueLookup over a venue list. */
export class MemoryVenueLookup implements VenueLookup {
  constructor(private readonly venues: Venue[]) {}

  async usableVenues(input: { city: City; budgetCap: number }) {
    return this.venues
      .filter((v) => v.city === input.city && v.pricePerPerson <= input.budgetCap)
      .sort((a, b) => a.pricePerPerson - b.pricePerPerson);
  }

  async getVenue(input: { venueId: string }) {
    const venue = this.venues.find((v) => v.venueId === input.venueId);
    if (!venue) throw new NotFound('Venue not found');
    return venue;
  }
}

/** A meeting that is over no longer counts as a live group. */
function notOver(g: { slotDateTime: string }, now: Date): boolean {
  return meetingPhase(g.slotDateTime, now) !== 'past';
}
