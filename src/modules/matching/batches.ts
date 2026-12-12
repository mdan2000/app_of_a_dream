/**
 * Splits a city's candidates into batches before Claude is called, so each Claude call stays small
 * enough to answer inside the round budget (48+ people in one call ran past its time limit).
 * Buckets follow the rule grouper: busiest shared slot first, each person in one bucket. A bucket
 * over BATCH_MAX is cut into balanced batches; people left over join a batch where enough people
 * share a slot with them, or go to the rule-based pass after Claude.
 */
import type { Slot } from '@/contracts/identity';
import { hasUsableVenue } from './filters';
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
  let remaining = candidates.filter((person) => {
    const usable = hasUsableVenue(person.budgetMax, ctx.cheapestVenuePrice);
    if (!usable) out.push(person);
    return usable;
  });

  for (let slot = busiestSlot(remaining, ctx.minGroup); slot;) {
    const bucket = remaining.filter((p) => p.freeSlots.includes(slot!));
    let offset = 0;
    for (const size of chunkSizes(bucket.length, ctx.minGroup, BATCH_MAX)) {
      batches.push({ slot, members: bucket.slice(offset, offset + size) });
      offset += size;
    }
    const taken = new Set(bucket.slice(0, offset).map((p) => p.participantId));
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
