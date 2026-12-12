import { describe, expect, it } from 'vitest';
import {
  byPriority,
  pairKey,
  priorityOrder,
  repeatPairs,
  spread,
  summarizeHistory,
  withHistory,
} from '@/modules/matching/history';
import type { Candidate } from '@/modules/matching/types';
import { candidate, candidates } from '../factories';

const ids = (parts: Candidate[][]) => parts.map((part) => part.map((p) => p.participantId));

/** Everyone in each part met everyone else in it. */
function allMet(parts: Candidate[][]): Set<string> {
  const met = new Set<string>();
  for (const part of parts) {
    part.forEach((a, i) => {
      for (const b of part.slice(i + 1)) met.add(pairKey(a.participantId, b.participantId));
    });
  }
  return met;
}

describe('fairness plan step 1: meeting history summary', () => {
  it('counts meetings per person, the latest approval, and every pair that met', () => {
    const history = summarizeHistory([
      { attendeeIds: ['a', 'b', 'c'], approvedAt: '2026-12-01T10:00:00.000Z' },
      { attendeeIds: ['a', 'd'], approvedAt: '2026-12-05T10:00:00.000Z' },
      { attendeeIds: ['e'], approvedAt: '2026-12-03T10:00:00.000Z' },
    ]);
    expect(Object.fromEntries(history.meetingCount)).toEqual({ a: 2, b: 1, c: 1, d: 1, e: 1 });
    expect(history.lastApprovedAt.get('a')).toBe('2026-12-05T10:00:00.000Z');
    expect(history.lastApprovedAt.get('b')).toBe('2026-12-01T10:00:00.000Z');
    expect([...history.metBefore].sort()).toEqual(
      [pairKey('a', 'b'), pairKey('a', 'c'), pairKey('b', 'c'), pairKey('a', 'd')].sort(),
    );
  });

  it('pair keys do not depend on the order', () => {
    expect(pairKey('x', 'y')).toBe(pairKey('y', 'x'));
    expect(pairKey('x', 'y')).not.toBe(pairKey('x', 'z'));
  });

  it('adds meetingCount and waitingSince to candidates (sign-up when they never met)', () => {
    const history = summarizeHistory([
      { attendeeIds: ['p-a'], approvedAt: '2026-12-05T10:00:00.000Z' },
    ]);
    const a = candidate({ participantId: 'p-a' });
    const b = candidate({ participantId: 'p-b' });
    const joined = new Map([
      ['p-a', '2026-11-01T00:00:00.000Z'],
      ['p-b', '2026-11-02T00:00:00.000Z'],
    ]);
    const [ea, eb] = withHistory([a, b], history, (id) => joined.get(id)!);
    expect(ea).toMatchObject({ meetingCount: 1, waitingSince: '2026-12-05T10:00:00.000Z' });
    expect(eb).toMatchObject({ meetingCount: 0, waitingSince: '2026-11-02T00:00:00.000Z' });
  });
});

describe('fairness plan step 2: priority order', () => {
  it('fewest meetings first, then whoever has waited longest, else the order given', () => {
    // No history at all counts as 0 meetings, waiting since forever.
    const veteran = candidate({ meetingCount: 3, waitingSince: '2026-01-01T00:00:00.000Z' });
    const oneLate = candidate({ meetingCount: 1, waitingSince: '2026-12-10T00:00:00.000Z' });
    const oneEarly = candidate({ meetingCount: 1, waitingSince: '2026-12-01T00:00:00.000Z' });
    const newcomer = candidate({ meetingCount: 0, waitingSince: '2026-12-11T00:00:00.000Z' });
    const plainA = candidate();
    const plainB = candidate();
    expect(priorityOrder([veteran, oneLate, plainA, oneEarly, newcomer, plainB])).toEqual([
      plainA,
      plainB,
      newcomer,
      oneEarly,
      oneLate,
      veteran,
    ]);
    expect(byPriority(plainA, plainB)).toBe(0);
  });

  it('does not change the list it is given', () => {
    const list = [candidate({ meetingCount: 2 }), candidate({ meetingCount: 0 })];
    const copy = [...list];
    priorityOrder(list);
    expect(list).toEqual(copy);
  });
});

describe('fairness plan step 3: greedy spread of people who met before', () => {
  it('without history it is the plain cut, in order', () => {
    const people = candidates(7);
    expect(ids(spread(people, [4, 3]))).toEqual([
      people.slice(0, 4).map((p) => p.participantId),
      people.slice(4).map((p) => p.participantId),
    ]);
    expect(ids(spread(people, [3, 3], new Set()))).toEqual(
      ids([people.slice(0, 3), people.slice(3, 6)]),
    );
  });

  it('puts people who met into different parts when it can', () => {
    const [a, b, c, d] = candidates(4);
    const met = new Set([pairKey(a!.participantId, b!.participantId)]);
    const parts = spread([a!, b!, c!, d!], [2, 2], met);
    expect(ids(parts)).toEqual([
      [a!.participantId, c!.participantId],
      [b!.participantId, d!.participantId],
    ]);
    expect(repeatPairs(ids(parts), met)).toBe(0);
  });

  it('never drops anyone: a full part forces a repeat rather than leaving someone out', () => {
    const people = candidates(4);
    const met = allMet([people]);
    const parts = spread(people, [4], met);
    expect(parts[0]).toHaveLength(4);
    expect(repeatPairs(ids(parts), met)).toBe(6);
  });

  it('counts repeated pairs inside groups', () => {
    const met = new Set([pairKey('a', 'b'), pairKey('c', 'd')]);
    expect(
      repeatPairs(
        [
          ['a', 'b', 'c'],
          ['d', 'e'],
        ],
        met,
      ),
    ).toBe(1);
    expect(repeatPairs([['a', 'b']], undefined)).toBe(0);
  });
});
