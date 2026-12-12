/** U3 Matching data access over matching_round, match_group and pool_entry (C1). */
import type { City } from '@/contracts/identity';
import type {
  CoverageReport,
  GroupStatus,
  NewGroup,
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
  /** FR6.4 +1: a person added to an existing pending group, with the group's new cap. */
  plusOnes: Array<{ groupId: string; participantId: string; budgetCap: number }>;
  /** People placed this round: they leave the pool. */
  placedIds: string[];
  /** People not placed: their pool entries after this round. */
  missed: PoolEntry[];
  report: CoverageReport;
}

export interface MatchingStore {
  /** Claims the city's running lock; null when a round is already running there (AC4.1.2). */
  startRound(input: StartRoundInput): Promise<string | null>;
  /** Saves the round's groups, +1s, pool changes and coverage report; returns the new groups. */
  commitRound(commit: RoundCommit): Promise<StoredGroup[]>;
  finishRound(roundId: string, at: Date): Promise<void>;
  failRound(roundId: string, at: Date): Promise<void>;
  /** C3 recovery: pending groups in the city with no ticket become cancelled; their members. */
  cancelGroupsWithoutTicket(city: City): Promise<string[]>;
  /** Members of pending or approved groups in the city (FR6.6). */
  groupedIds(city: City): Promise<Set<string>>;
  listPendingGroups(city: City): Promise<StoredGroup[]>;
  getGroup(groupId: string): Promise<StoredGroup | null>;
  /** Moves a group whose status is one of `from` to `to`; null when nothing changed. */
  setGroupStatus(
    groupId: string,
    from: GroupStatus[],
    to: GroupStatus,
  ): Promise<StoredGroup | null>;
  removeMember(groupId: string, participantId: string): Promise<void>;
  listPool(city: City): Promise<PoolEntry[]>;
  getPoolEntry(participantId: string): Promise<PoolEntry | null>;
  /** Adds waiting entries for people not in the pool yet; existing entries are kept. */
  addToPool(participantIds: string[], city: City): Promise<void>;
  /** Puts people back as fresh waiting entries (rounds missed reset to 0). */
  returnToPool(participantIds: string[], city: City): Promise<void>;
  /** The city's most recent round (optionally with that status), or null. */
  latestRound(city: City, status?: RoundStatus): Promise<RoundRecord | null>;
}
