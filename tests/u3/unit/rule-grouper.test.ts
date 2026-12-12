import { describe, expect, it } from 'vitest';
import { SLOTS } from '@/contracts/identity';
import { checkGroup } from '@/modules/matching/filters';
import { pairKey, repeatPairs } from '@/modules/matching/history';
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

  describe('fairness plan step 2: people with fewer meetings go first', () => {
    it('when a bucket is cut, the people with more meetings wait', () => {
      const veteran = candidate({ meetingCount: 2, budgetMax: 30 });
      const b = candidate({ meetingCount: 1, budgetMax: 20 });
      const c = candidate({ meetingCount: 1, budgetMax: 20 });
      // The lowest budget would have been cut before: priority comes first now.
      const newcomer = candidate({ meetingCount: 0, budgetMax: 0 });
      const people = [veteran, b, c, newcomer];
      const { groups, unplaced } = ruleGroup(people, { ...CTX, maxGroup: 3 });
      expect(unplaced).toEqual([veteran.participantId]);
      expect([...groups[0]!.memberIds].sort()).toEqual(
        [newcomer, b, c].map((p) => p.participantId).sort(),
      );
    });

    it('a leftover newcomer takes the last place in a group before a veteran', () => {
      const claudes = candidates(14);
      const veteran = candidate({ meetingCount: 2 });
      const newcomer = candidate({ meetingCount: 0 });
      const people = [...claudes, veteran, newcomer];
      const existing: ProposedGroup[] = [
        { memberIds: claudes.map((p) => p.participantId), reason: 'Claude said so.' },
      ];
      const { groups, unplaced } = extendGrouping(existing, people, CTX);
      expect(unplaced).toEqual([veteran.participantId]);
      expect(groups[0]!.memberIds).toContain(newcomer.participantId);
    });
  });

  describe('fairness plan step 5: a fallback round mixes people too', () => {
    const metIn = (groups: ProposedGroup[]) => {
      const met = new Set<string>();
      for (const { memberIds } of groups) {
        memberIds.forEach((a, i) => {
          for (const b of memberIds.slice(i + 1)) met.add(pairKey(a, b));
        });
      }
      return met;
    };

    it('the same pool again makes groups that mix the earlier ones', () => {
      const people = candidates(30);
      const first = ruleGroup(people, CTX).groups;
      expect(first.map((g) => g.memberIds.length)).toEqual([15, 15]);
      const met = metIn(first);
      const again = ruleGroup(people, CTX).groups;
      expect(again).toEqual(first);
      const second = ruleGroup(people, { ...CTX, metBefore: met });
      expect(second.unplaced).toEqual([]);
      expectValid(second.groups, people);
      for (const group of second.groups) {
        for (const old of first) {
          expect(group.memberIds.some((id) => old.memberIds.includes(id))).toBe(true);
        }
      }
      const before = repeatPairs(
        first.map((g) => g.memberIds),
        met,
      );
      const after = repeatPairs(
        second.groups.map((g) => g.memberIds),
        met,
      );
      expect(after).toBeLessThan(before / 2);
    });

    it('still places everyone when everybody already met (a soft preference only)', () => {
      const people = candidates(6);
      const met = metIn([{ memberIds: people.map((p) => p.participantId), reason: '' }]);
      const { groups, unplaced } = ruleGroup(people, { ...CTX, metBefore: met });
      expect(unplaced).toEqual([]);
      expect(groups.flatMap((g) => g.memberIds)).toHaveLength(6);
    });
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
