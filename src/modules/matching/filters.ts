/** FR6.2 / AC4.2.1 hard filters: one city, a shared slot, and a venue the group's cap can pay. */
import { SLOTS, type City, type Slot } from '@/contracts/identity';
import type { Candidate, FilterBreach, GroupingContext } from './types';

export function byCity<T extends { city: City }>(people: readonly T[]): Map<City, T[]> {
  const out = new Map<City, T[]>();
  for (const person of people) {
    const list = out.get(person.city) ?? [];
    list.push(person);
    out.set(person.city, list);
  }
  return out;
}

/** Slots every member has free, in the fixed SLOTS order. */
export function sharedSlots(members: ReadonlyArray<Pick<Candidate, 'freeSlots'>>): Slot[] {
  if (members.length === 0) return [];
  return SLOTS.filter((slot) => members.every((m) => m.freeSlots.includes(slot)));
}

export function slotCounts(people: ReadonlyArray<Pick<Candidate, 'freeSlots'>>): Map<Slot, number> {
  const counts = new Map<Slot, number>();
  for (const person of people) {
    for (const slot of person.freeSlots) counts.set(slot, (counts.get(slot) ?? 0) + 1);
  }
  return counts;
}

/** The group's budget cap: the lowest maximum budget among its members. */
export function budgetCap(members: ReadonlyArray<Pick<Candidate, 'budgetMax'>>): number {
  return Math.min(...members.map((m) => m.budgetMax));
}

/** A usable venue exists when the cheapest one costs no more than the cap (C4). */
export function hasUsableVenue(cap: number, cheapestVenuePrice: number | null): boolean {
  return cheapestVenuePrice !== null && cheapestVenuePrice <= cap;
}

/** Null when the group passes every hard filter; otherwise the first one it breaks. */
export function checkGroup(
  members: readonly Candidate[],
  ctx: GroupingContext,
): FilterBreach | null {
  if (members.length < ctx.minGroup || members.length > ctx.maxGroup) return 'size';
  if (new Set(members.map((m) => m.city)).size !== 1) return 'city';
  if (sharedSlots(members).length === 0) return 'no_shared_slot';
  if (!hasUsableVenue(budgetCap(members), ctx.cheapestVenuePrice)) return 'no_venue';
  return null;
}
