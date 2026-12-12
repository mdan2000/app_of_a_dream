/** U3 Matching domain types (FR6, C1 matching_round / pool_entry / match_group). */
import type { City, PreferredGroupSize, Slot } from '@/contracts/identity';

/** One complete, ungrouped person a round may place (listEligible minus grouped people). */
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
}

/** What every grouper needs besides the people. */
export interface GroupingContext {
  minGroup: number;
  maxGroup: number;
  /** Cheapest venue in the city (C4); null when the city has none. */
  cheapestVenuePrice: number | null;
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
  /** Complete, ungrouped people in the city right now. */
  waiting: number;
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
