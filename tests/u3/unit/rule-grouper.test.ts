import { describe, expect, it } from 'vitest';
import { SLOTS } from '@/contracts/identity';
import { checkGroup } from '@/modules/matching/filters';
import { extendGrouping, ruleGroup } from '@/modules/matching/rule-grouper';
import type { Candidate, ProposedGroup } from '@/modules/matching/types';
import { CTX, candidate, candidates } from '../factories';

function membersOf(group: ProposedGroup, people: Candidate[]): Candidate[] {
  const byId = new Map(people.map((p) => [p.participantId, p]));
  return group.memberIds.map((id) => byId.get(id)!);
}

function expectValid(groups: ProposedGroup[], people: Candidate[]) {
  const seen = new Set<string>();
  for (const group of groups) {
    expect(checkGroup(membersOf(group, people), CTX)).toBeNull();
    expect(group.reason.trim()).not.toBe('');
    for (const id of group.memberIds) {
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
  }
}

describe('rule-based grouper (fallback, AC4.2.4)', () => {
  it('groups people who share a slot into one group of 3-15', () => {
    const people = candidates(6);
    const { groups, unplaced } = ruleGroup(people, CTX);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.memberIds).toHaveLength(6);
    expect(unplaced).toEqual([]);
    expectValid(groups, people);
  });

  it('places nobody below the minimum group size', () => {
    const people = candidates(2);
    expect(ruleGroup(people, CTX)).toEqual({
      groups: [],
      unplaced: people.map((p) => p.participantId),
    });
  });

  it('splits a big slot bucket into balanced groups of at most 15', () => {
    const people = candidates(31);
    const { groups, unplaced } = ruleGroup(people, CTX);
    expect(groups.map((g) => g.memberIds.length).sort()).toEqual([10, 10, 11]);
    expect(unplaced).toEqual([]);
    expectValid(groups, people);
  });

  it('buckets by slot first, then by budget', () => {
    const evening = [
      ...candidates(3, { freeSlots: ['weekday-evening'], budgetMax: 0 }),
      ...candidates(3, { freeSlots: ['weekday-evening'], budgetMax: 30 }),
    ];
    const morning = candidates(4, { freeSlots: ['weekend-morning'] });
    const people = [...evening, ...morning];
    const { groups } = ruleGroup(people, { ...CTX, maxGroup: 3 });
    expectValid(groups, people);
    expect(groups).toHaveLength(3);
    const caps = groups.map((g) => Math.min(...membersOf(g, people).map((m) => m.budgetMax)));
    // The two evening groups keep their budgets apart: one at 0, one at 30.
    expect(caps.sort((a, b) => a - b)).toEqual([0, 10, 30]);
  });

  it('lets a small remainder join an existing group that has room', () => {
    const people = [
      ...candidates(4, { freeSlots: ['weekday-evening', 'weekend-morning'] }),
      candidate({ freeSlots: ['weekend-morning'] }),
    ];
    const { groups, unplaced } = ruleGroup(people, CTX);
    expect(unplaced).toEqual([]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.memberIds).toHaveLength(5);
    expectValid(groups, people);
  });

  it('leaves out people whose budget no venue fits', () => {
    const poor = candidate({ budgetMax: 0 });
    const people = [...candidates(3), poor];
    const { groups, unplaced } = ruleGroup(people, { ...CTX, cheapestVenuePrice: 5 });
    expect(unplaced).toEqual([poor.participantId]);
    expect(groups).toHaveLength(1);
    expect(ruleGroup(people, { ...CTX, cheapestVenuePrice: null }).groups).toEqual([]);
  });

  it('extends existing groups: leftovers form new groups or join one with room', () => {
    const people = [
      ...candidates(3),
      ...candidates(3, { freeSlots: ['weekend-evening'] }),
      candidate({ freeSlots: ['weekday-evening'] }),
    ];
    const existing: ProposedGroup[] = [
      { memberIds: people.slice(0, 3).map((p) => p.participantId), reason: 'Claude said so.' },
    ];
    const { groups, unplaced } = extendGrouping(existing, people, CTX);
    expect(unplaced).toEqual([]);
    expect(groups[0]!.reason).toBe('Claude said so.');
    expect(groups[0]!.memberIds).toHaveLength(4);
    expect(groups).toHaveLength(2);
    expectValid(groups, people);
  });

  it('groups 114 people in well under a second', () => {
    const people = Array.from({ length: 114 }, (_, i) =>
      candidate({
        freeSlots: [SLOTS[i % SLOTS.length]!, SLOTS[(i * 7) % SLOTS.length]!],
        budgetMax: [0, 10, 20, 35][i % 4]!,
      }),
    );
    const started = performance.now();
    const { groups, unplaced } = ruleGroup(people, CTX);
    const ms = performance.now() - started;
    expect(ms).toBeLessThan(1_000);
    expectValid(groups, people);
    expect(unplaced.length).toBeLessThan(6);
  });
});
