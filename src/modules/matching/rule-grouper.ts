/**
 * Rule-based grouper (AC4.2.4): the fallback when Claude's output is unusable or out of time.
 * Buckets people by shared slot (busiest slot first), then by budget, and cuts each bucket into
 * balanced groups of minGroup-maxGroup, fewest meetings first and spreading people who met before
 * (fairness plan steps 2 and 5). Leftovers join a group with room when the filters allow.
 * Pure and linear-ish: 114 people group in a few milliseconds.
 */
import { SLOTS, type Slot } from '@/contracts/identity';
import { budgetCap, checkGroup, hasUsableVenue, sharedSlots } from './filters';
import { priorityOrder, spread } from './history';
import type { Candidate, GroupingContext, ProposedGroup } from './types';

export interface RuleGrouping {
  groups: ProposedGroup[];
  /** Candidates no group could take, in input order. */
  unplaced: string[];
}

interface DraftGroup {
  members: Candidate[];
  /** Kept from an existing (Claude) group; rule-made groups get theirs at the end. */
  reason: string | null;
}

/** Group sizes for n people: balanced, each within [min, max]; may leave a remainder. */
export function chunkSizes(n: number, min: number, max: number): number[] {
  if (n < min) return [];
  let k = Math.ceil(n / max);
  let total = n;
  if (Math.floor(n / k) < min) {
    k = Math.floor(n / min);
    total = Math.min(n, k * max);
  }
  const base = Math.floor(total / k);
  const extra = total % k;
  return Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
}

function byBudgetDesc(a: Candidate, b: Candidate): number {
  return b.budgetMax - a.budgetMax || a.participantId.localeCompare(b.participantId);
}

/** The busiest slot among the people left, if at least minGroup share it. */
export function busiestSlot(people: readonly Candidate[], min: number): Slot | null {
  let best: Slot | null = null;
  let bestCount = 0;
  for (const slot of SLOTS) {
    const count = people.filter((p) => p.freeSlots.includes(slot)).length;
    if (count > bestCount) {
      best = slot;
      bestCount = count;
    }
  }
  return bestCount >= min ? best : null;
}

function slotLabel(slot: Slot): string {
  return slot.replace('-', ' ');
}

export function ruleReason(members: readonly Candidate[]): string {
  const slot = sharedSlots(members)[0];
  const when = slot ? slotLabel(slot) : 'the same time';
  return `Rule-based match: all ${members.length} of you are free on ${when} and fit a budget of ${budgetCap(members)} EUR.`;
}

/** Leftovers join the group with the most room whose filters still pass with them in it. */
function joinLeftovers(drafts: DraftGroup[], leftovers: Candidate[], ctx: GroupingContext) {
  const unplaced: Candidate[] = [];
  for (const person of leftovers) {
    const fits = drafts
      .filter((d) => d.members.length < ctx.maxGroup)
      .filter((d) => checkGroup([...d.members, person], ctx) === null)
      .sort((a, b) => a.members.length - b.members.length);
    if (fits[0]) fits[0].members.push(person);
    else unplaced.push(person);
  }
  return unplaced;
}

/**
 * Keeps the existing groups and places everyone else: new slot buckets first, then leftovers
 * join a group with room (existing or new).
 */
export function extendGrouping(
  existing: readonly ProposedGroup[],
  candidates: readonly Candidate[],
  ctx: GroupingContext,
): RuleGrouping {
  const byId = new Map(candidates.map((c) => [c.participantId, c]));
  const drafts: DraftGroup[] = existing.map((g) => ({
    members: g.memberIds.map((id) => byId.get(id)!),
    reason: g.reason,
  }));
  const placed = new Set(existing.flatMap((g) => g.memberIds));

  const noVenue: Candidate[] = [];
  let remaining: Candidate[] = [];
  for (const person of candidates) {
    if (placed.has(person.participantId)) continue;
    if (!hasUsableVenue(person.budgetMax, ctx.cheapestVenuePrice)) noVenue.push(person);
    else remaining.push(person);
  }

  // Fairness plan step 2: fewest meetings first, so whoever must wait has had more meetings.
  remaining = priorityOrder(remaining);
  for (let slot = busiestSlot(remaining, ctx.minGroup); slot;) {
    const bucket = remaining.filter((p) => p.freeSlots.includes(slot!));
    const sizes = chunkSizes(bucket.length, ctx.minGroup, ctx.maxGroup);
    // A cut bucket keeps the people first in priority; within it, budgets stay together, and
    // people who met before are spread across the groups (fairness plan step 5).
    const kept = bucket
      .slice(
        0,
        sizes.reduce((n, size) => n + size, 0),
      )
      .sort(byBudgetDesc);
    for (const members of spread(kept, sizes, ctx.metBefore)) {
      drafts.push({ members, reason: null });
    }
    const taken = new Set(kept.map((p) => p.participantId));
    remaining = remaining.filter((p) => !taken.has(p.participantId));
    // Every bucket has at least minGroup people, so each pass places someone and this ends.
    slot = busiestSlot(remaining, ctx.minGroup);
  }

  const stillOut = new Set(
    [...joinLeftovers(drafts, remaining, ctx), ...noVenue].map((p) => p.participantId),
  );
  return {
    groups: drafts.map((d) => ({
      memberIds: d.members.map((m) => m.participantId),
      reason: d.reason ?? ruleReason(d.members),
    })),
    unplaced: candidates.map((c) => c.participantId).filter((id) => stillOut.has(id)),
  };
}

/** Rule-based grouping of everyone (the fallback path). */
export function ruleGroup(candidates: readonly Candidate[], ctx: GroupingContext): RuleGrouping {
  return extendGrouping([], candidates, ctx);
}
