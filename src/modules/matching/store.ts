/** U3 Matching data access over matching_round, match_group and pool_entry (C1). */
import type { City, Slot } from '@/contracts/identity';
import type {
  AttendedMeeting,
  CoverageReport,
  GroupStatus,
  NewGroup,
  NotPlaced,
  PoolEntry,
  RoundRecord,
  RoundStatus,
  RoundTrigger,
  StoredGroup,
} from './types';

export interface StartRoundInput {
  city: City;
  trigger: RoundTrigger;
  now: Date;
  /** A running round that started before this is from a crashed process: it is marked failed. */
  staleBefore: Date;
}

/** Everything one round writes, saved in one transaction. */
export interface RoundCommit {
  roundId: string;
  city: City;
  /** Saved as pending groups of this round. */
  newGroups: NewGroup[];
  /**
   * FR6.4 +1: a person added to an existing pending group, with the group's new cap. If U4
   * approved (or cancelled) the group's ticket since the round read it, the +1 is skipped and
   * `ifClosed` applies instead: the person stays in the pool and is reported as not placed.
   */
  plusOnes: PlusOne[];
  /** People placed this round: they leave the pool. */
  placedIds: string[];
  /** People not placed: their pool entries after this round. */
  missed: PoolEntry[];
  report: CoverageReport;
}

export interface PlusOne {
  groupId: string;
  participantId: string;
  budgetCap: number;
  ifClosed: { missed: PoolEntry; notPlaced: NotPlaced };
}

/** What was actually saved: the new groups and the report after any skipped +1. */
export interface RoundCommitResult {
  groups: StoredGroup[];
  report: CoverageReport;
}

/** Turns +1s into groups that closed meanwhile back into "not placed" (FR6.4, C3). */
export function withoutClosedPlusOnes(commit: RoundCommit, closed: PlusOne[]): RoundCommit {
  if (closed.length === 0) return commit;
  const skipped = new Set(closed.map((p) => p.participantId));
  return {
    ...commit,
    plusOnes: commit.plusOnes.filter((p) => !closed.includes(p)),
    placedIds: commit.placedIds.filter((id) => !skipped.has(id)),
    missed: [...commit.missed, ...closed.map((p) => p.ifClosed.missed)],
    report: {
      ...commit.report,
      placed: commit.report.placed - skipped.size,
      notPlaced: [...commit.report.notPlaced, ...closed.map((p) => p.ifClosed.notPlaced)],
    },
  };
}

export interface MatchingStore {
  /** Claims the city's running lock; null when a round is already running there (AC4.1.2). */
  startRound(input: StartRoundInput): Promise<string | null>;
  /** Saves the round's groups, +1s, pool changes and coverage report in one transaction. */
  commitRound(commit: RoundCommit): Promise<RoundCommitResult>;
  finishRound(roundId: string, at: Date): Promise<void>;
  /**
   * An automatic trigger found the city's round running: ask that round to run once more when it
   * ends, so the newcomer is not left waiting. False when no round is running any more.
   */
  requestRerun(city: City): Promise<boolean>;
  /** Whether a rerun was requested for this round (read once it has finished). */
  rerunRequested(roundId: string): Promise<boolean>;
  failRound(roundId: string, at: Date): Promise<void>;
  /** C3 recovery: pending groups in the city with no ticket become cancelled; their members. */
  cancelGroupsWithoutTicket(city: City): Promise<string[]>;
  /**
   * Members of pending or approved groups in the city whose meeting has not ended by `now`
   * (FR6.6). A meeting that is over no longer keeps its members out of the pool.
   */
  groupedIds(city: City, now: Date): Promise<Set<string>>;
  /**
   * Every pending or approved group, any city, whose meeting has not ended by `now` (meetings
   * plan step 6: each person's meetings).
   */
  liveGroups(now: Date): Promise<StoredGroup[]>;
  listPendingGroups(city: City): Promise<StoredGroup[]>;
  getGroup(groupId: string): Promise<StoredGroup | null>;
  /** Moves a group whose status is one of `from` to `to`; null when nothing changed. */
  setGroupStatus(
    groupId: string,
    from: GroupStatus[],
    to: GroupStatus,
  ): Promise<StoredGroup | null>;
  removeMember(groupId: string, participantId: string): Promise<void>;
  /** Moves a pending or approved group to another slot and start (meetings plan step 5). */
  reschedule(groupId: string, sharedSlot: Slot, slotDateTime: string): Promise<void>;
  /** Adds a member back (no-op when already in): a no -> yes rejoin (meetings plan step 2). */
  addMember(groupId: string, participantId: string): Promise<void>;
  listPool(city: City): Promise<PoolEntry[]>;
  getPoolEntry(participantId: string): Promise<PoolEntry | null>;
  /** Adds waiting entries for people not in the pool yet; existing entries are kept. */
  addToPool(participantIds: string[], city: City): Promise<void>;
  /** Puts people back as fresh waiting entries (rounds missed reset to 0). */
  returnToPool(participantIds: string[], city: City): Promise<void>;
  /** The city's most recent round (optionally with that status), or null. */
  latestRound(city: City, status?: RoundStatus): Promise<RoundRecord | null>;
  /**
   * Fairness plan step 1, one query per round: the approved meetings any of these people were
   * invited to and did not decline, each with those of them still attending (past and upcoming).
   */
  meetingHistory(participantIds: string[]): Promise<AttendedMeeting[]>;
}
