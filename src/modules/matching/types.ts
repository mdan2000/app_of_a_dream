/** U3 Matching domain types (FR6, C1 matching_round / pool_entry / match_group). */
import type { City, PreferredGroupSize, Slot } from '@/contracts/identity';

/** One complete person a round may place (fewer than 3 upcoming meetings, a free time that fits). */
export interface Candidate {
  participantId: string;
  name: string;
  city: City;
  interestsGoals: string | null;
  helpWith: string | null;
  comfortLevel: number | null;
  preferredGroupSize: PreferredGroupSize | null;
  freeSlots: Slot[];
  budgetMax: number;
  /**
   * Fairness plan step 1: approved meetings the person was invited to and did not decline, past
   * and upcoming. Missing means 0.
   */
  meetingCount?: number;
  /** When the person started waiting (ISO): their last such meeting's approval, else sign-up. */
  waitingSince?: string;
}

/** What every grouper needs besides the people. */
export interface GroupingContext {
  minGroup: number;
  maxGroup: number;
  /** Cheapest venue in the city (C4); null when the city has none. */
  cheapestVenuePrice: number | null;
  /** Fairness plan step 3: pairKey()s of candidates who already met (a soft preference only). */
  metBefore?: ReadonlySet<string>;
}

/**
 * One approved meeting (ticket approved) as the meeting history sees it: only the asked-about
 * people who were invited and did not decline (or get removed).
 */
export interface AttendedMeeting {
  attendeeIds: string[];
  /** When the ticket was approved (ISO). */
  approvedAt: string;
}

/** A group proposed by Claude or the rule-based grouper, before it is saved. */
export interface ProposedGroup {
  memberIds: string[];
  reason: string;
}

export interface Grouping {
  groups: ProposedGroup[];
  /** True when the rule-based grouper produced any batch's groups instead of Claude (AC4.2.4). */
  usedFallback: boolean;
  /** Batches sent to Claude (planBatches). */
  batches: number;
  /** Batches that fell back to the rule-based grouper. */
  fallbackBatches: number;
}

export type FilterBreach = 'size' | 'city' | 'no_shared_slot' | 'no_venue';

export type GroupStatus = 'pending' | 'approved' | 'cancelled';
export type PoolStatus = 'waiting' | 'not_this_round';
export type RoundTrigger = 'auto' | 'manual';
export type RoundStatus = 'running' | 'finished' | 'failed';

/** Why someone was not placed (FR6.8); the UI translates the code. */
export type NotPlacedReason = 'no_venue' | 'no_shared_slot' | 'not_grouped' | 'no_group_fits';

export interface NotPlaced {
  participantId: string;
  name: string;
  reason: NotPlacedReason;
  /** The person's S5 status after this round. */
  status: PoolStatus;
}

export interface CoverageReport {
  eligible: number;
  placed: number;
  notPlaced: NotPlaced[];
  usedFallback: boolean;
  /** Batches the round sent to Claude. */
  batches: number;
  /** Batches that fell back to the rule-based grouper (shown to the approver). */
  fallbackBatches: number;
  /**
   * Fairness plan step 6: pairs placed together this round who had met before. On the round's
   * own result and log line; not saved with the round (no column), so absent when read back.
   */
  repeatPairs?: number;
}

export interface StoredGroup {
  groupId: string;
  city: City;
  memberIds: string[];
  sharedSlot: Slot;
  slotDateTime: string;
  budgetCap: number;
  reason: string;
  status: GroupStatus;
  roundId: string | null;
}

export type NewGroup = Omit<StoredGroup, 'groupId' | 'status'>;

export interface PoolEntry {
  participantId: string;
  city: City;
  roundsMissed: number;
  status: PoolStatus;
}

export interface RoundRecord {
  roundId: string;
  city: City;
  trigger: RoundTrigger;
  status: RoundStatus;
  startedAt: string;
  finishedAt: string | null;
  /** The coverage report; null unless the round has finished. */
  report: CoverageReport | null;
}

/** C8 /api/matching/coverage row (C8 fields plus additive details for S7). */
export interface CoverageRow {
  city: City;
  /** Complete people in the city who can take a new meeting right now (fairness plan step 7). */
  waiting: number;
  /** Complete people in the city taking a break (fairness plan step 8). */
  onBreak: number;
  placed: number;
  eligible: number;
  notPlaced: Array<{
    participantId: string;
    name: string;
    reason: NotPlacedReason;
    status: PoolStatus;
  }>;
  running: boolean;
  lastRound: {
    roundId: string;
    trigger: RoundTrigger;
    status: RoundStatus;
    finishedAt: string | null;
    usedFallback: boolean;
    batches: number;
    fallbackBatches: number;
  } | null;
}
