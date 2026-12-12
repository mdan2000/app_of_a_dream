import { describe, expect, it } from 'vitest';
import rows from '../../../kit_hackathon_networking/json/respuestas.json';
import type { Slot } from '@/contracts/identity';
import { buildDataset } from '@/modules/demo-data/dataset';
import { BATCH_MAX, planBatches, type BatchPlan } from '@/modules/matching/batches';
import type { Candidate } from '@/modules/matching/types';
import { CTX, candidate, candidates } from '../factories';

/** Madrid in U5's "live" dataset: the 48 people of the live demo. */
function liveMadrid(): Candidate[] {
  return buildDataset('live', rows)
    .people.filter((p) => p.city === 'Madrid')
    .map((p) => ({
      participantId: p.participantId,
      name: p.name,
      city: p.city,
      interestsGoals: p.interestsGoals,
      helpWith: p.helpWith,
      comfortLevel: p.comfortLevel,
      preferredGroupSize: p.preferredGroupSize,
      freeSlots: p.freeSlots,
      budgetMax: p.budgetMax ?? 0,
    }));
}

function everyone(plan: BatchPlan): string[] {
  return [
    ...plan.batches.flatMap((b) => b.members.map((m) => m.participantId)),
    ...plan.leftovers.map((m) => m.participantId),
  ];
}

/** How many other batch members share at least one slot with this person. */
function sharers(person: Candidate, members: readonly Candidate[]): number {
  return members.filter(
    (m) => m !== person && m.freeSlots.some((slot) => person.freeSlots.includes(slot)),
  ).length;
}

function expectWellFormed(plan: BatchPlan, people: readonly Candidate[]) {
  // Nobody is lost or duplicated.
  const ids = everyone(plan);
  expect(new Set(ids).size).toBe(ids.length);
  expect([...ids].sort()).toEqual(people.map((p) => p.participantId).sort());
  for (const batch of plan.batches) {
    expect(batch.members.length).toBeLessThanOrEqual(BATCH_MAX);
    expect(batch.members.length).toBeGreaterThanOrEqual(CTX.minGroup);
    // Most of the batch shares its slot; anyone merged in can still form a group with others.
    const onSlot = batch.members.filter((m) => m.freeSlots.includes(batch.slot));
    expect(onSlot.length).toBeGreaterThanOrEqual(CTX.minGroup);
    for (const member of batch.members) {
      expect(sharers(member, batch.members)).toBeGreaterThanOrEqual(CTX.minGroup - 1);
    }
  }
}

describe('planBatches: split a city before calling Claude', () => {
  it('puts one shared slot in one batch', () => {
    const people = candidates(6);
    const plan = planBatches(people, CTX);
    expect(plan.batches).toHaveLength(1);
    expect(plan.batches[0]!.slot).toBe('weekday-evening');
    expect(plan.leftovers).toEqual([]);
    expectWellFormed(plan, people);
  });

  it('buckets by the busiest slot first, the same order ruleGroup uses, each person once', () => {
    const busy = candidates(5, { freeSlots: ['weekend-morning', 'weekday-evening'] });
    const evening = candidates(3, { freeSlots: ['weekday-evening'] });
    const plan = planBatches([...busy, ...evening], CTX);
    expect(plan.batches.map((b) => b.slot)).toEqual(['weekday-evening']);
    expect(plan.batches[0]!.members).toHaveLength(8);
    expectWellFormed(plan, [...busy, ...evening]);
  });

  it('breaks ties in the fixed slot order', () => {
    const a = candidates(3, { freeSlots: ['weekend-evening'] });
    const b = candidates(3, { freeSlots: ['weekday-morning'] });
    const plan = planBatches([...a, ...b], CTX);
    expect(plan.batches.map((x) => x.slot)).toEqual(['weekday-morning', 'weekend-evening']);
  });

  it(`splits a bucket over ${BATCH_MAX} into balanced batches`, () => {
    const people = candidates(45);
    const plan = planBatches(people, CTX);
    expect(plan.batches.map((b) => b.members.length)).toEqual([15, 15, 15]);
    expectWellFormed(plan, people);
  });

  it('merges a leftover into a batch that has people sharing a slot with them', () => {
    const anchor = candidates(4, { freeSlots: ['weekday-evening'] });
    const both = candidates(2, { freeSlots: ['weekday-evening', 'weekend-morning'] });
    const late = candidate({ freeSlots: ['weekend-morning'] });
    const plan = planBatches([...anchor, ...both, late], CTX);
    expect(plan.batches).toHaveLength(1);
    expect(plan.batches[0]!.members).toContain(late);
    expect(plan.leftovers).toEqual([]);
    expectWellFormed(plan, [...anchor, ...both, late]);
  });

  it('leaves for the rules whoever shares a slot with too few people', () => {
    const anchor = candidates(4);
    const alone = candidate({ freeSlots: ['weekend-morning'] });
    const plan = planBatches([...anchor, alone], CTX);
    expect(plan.leftovers).toEqual([alone]);
    expectWellFormed(plan, [...anchor, alone]);
  });

  it('never sends people no venue can host', () => {
    const ctx = { ...CTX, cheapestVenuePrice: 10 };
    const rich = candidates(3, { budgetMax: 20 });
    const broke = candidates(2, { budgetMax: 0 });
    const plan = planBatches([...rich, ...broke], ctx);
    expect(plan.batches[0]!.members).toEqual(rich);
    expect(plan.leftovers).toEqual(broke);
  });

  it('sends nothing when fewer than minGroup people share any slot', () => {
    const slots: Slot[] = ['weekday-morning', 'weekday-afternoon', 'weekend-evening'];
    const people = slots.map((slot) => candidate({ freeSlots: [slot] }));
    expect(planBatches(people, CTX)).toEqual({ batches: [], leftovers: people });
    expect(planBatches([], CTX)).toEqual({ batches: [], leftovers: [] });
  });

  it("makes 3-4 batches of at most 20 from the live dataset's 48 Madrid people", () => {
    const madrid = liveMadrid();
    expect(madrid).toHaveLength(48);
    const plan = planBatches(madrid, CTX);
    expect(plan.batches.length).toBeGreaterThanOrEqual(3);
    expect(plan.batches.length).toBeLessThanOrEqual(4);
    expectWellFormed(plan, madrid);
  });
});
