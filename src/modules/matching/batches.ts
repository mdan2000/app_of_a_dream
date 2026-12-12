/**
 * Splits a city's candidates into batches before Claude is called, so each Claude call stays small
 * enough to answer inside the round budget (48+ people in one call ran past its time limit).
 * Buckets follow the rule grouper: busiest shared slot first, each person in one bucket. A bucket
 * over BATCH_MAX is cut into balanced batches, fewest meetings first, spreading people who met
 * before across them; people left over join a batch where enough people share a slot with them,
 * or go to the rule-based pass after Claude.
 */
import type { Slot } from '@/contracts/identity';
import { hasUsableVenue } from './filters';
import { priorityOrder, spread } from './history';
import { busiestSlot, chunkSizes } from './rule-grouper';
import type { Candidate, GroupingContext } from './types';

/** The most people one Claude call is asked to group. */
export const BATCH_MAX = 20;

export interface Batch {
  /** The slot every bucketed member shares (people merged in later share another slot). */
  slot: Slot;
  members: Candidate[];
}

export interface BatchPlan {
  batches: Batch[];
  /** People no batch can take (no venue, or too few share a slot with them), in input order. */
  leftovers: Candidate[];
}

function sharesSlot(a: Candidate, b: Candidate): boolean {
  return a.freeSlots.some((slot) => b.freeSlots.includes(slot));
}

export function planBatches(candidates: readonly Candidate[], ctx: GroupingContext): BatchPlan {
  const batches: Batch[] = [];
  const out: Candidate[] = [];
  // Fairness plan step 2: batches fill from the front, so fewest meetings first.
  let remaining = priorityOrder(
    candidates.filter((person) => {
      const usable = hasUsableVenue(person.budgetMax, ctx.cheapestVenuePrice);
      if (!usable) out.push(person);
      return usable;
    }),
  );

  for (let slot = busiestSlot(remaining, ctx.minGroup); slot;) {
    const bucket = remaining.filter((p) => p.freeSlots.includes(slot!));
    // Fairness plan step 3: people who met before are spread across the bucket's batches.
    const parts = spread(bucket, chunkSizes(bucket.length, ctx.minGroup, BATCH_MAX), ctx.metBefore);
    for (const members of parts) batches.push({ slot, members });
    const taken = new Set(parts.flat().map((p) => p.participantId));
    remaining = remaining.filter((p) => !taken.has(p.participantId));
    slot = busiestSlot(remaining, ctx.minGroup);
  }

  // Leftovers join the batch with room where the most people share a slot with them, as long as
  // enough do to form a group together.
  for (const person of remaining) {
    const best = batches
      .filter((b) => b.members.length < BATCH_MAX)
      .map((b) => ({ batch: b, sharing: b.members.filter((m) => sharesSlot(m, person)).length }))
      .filter((x) => x.sharing >= ctx.minGroup - 1)
      .sort((a, b) => b.sharing - a.sharing)[0];
    if (best) best.batch.members.push(person);
    else out.push(person);
  }

  const leftIds = new Set(out.map((p) => p.participantId));
  return { batches, leftovers: candidates.filter((p) => leftIds.has(p.participantId)) };
}
