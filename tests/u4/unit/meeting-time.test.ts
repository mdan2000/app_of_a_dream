/** Meetings plan Definitions and step 6: 2-hour meetings, phases, overlap and the limit of 3. */
import { describe, expect, it } from 'vitest';
import {
  MAX_UPCOMING_MEETINGS,
  MEETING_DURATION_MIN,
  joinBlocker,
  meetingPhase,
  overlaps,
} from '@/lib/meeting-time';

const at = (iso: string) => new Date(iso);
const START = '2026-12-15T18:30:00.000Z';

describe('meetingPhase', () => {
  it('is upcoming before the start, current for 2 hours, then past', () => {
    expect(MEETING_DURATION_MIN).toBe(120);
    expect(meetingPhase(START, at('2026-12-15T18:29:59.999Z'))).toBe('upcoming');
    expect(meetingPhase(START, at(START))).toBe('current');
    expect(meetingPhase(START, at('2026-12-15T20:29:59.999Z'))).toBe('current');
    expect(meetingPhase(START, at('2026-12-15T20:30:00.000Z'))).toBe('past');
  });
});

describe('overlaps (half-open [start, start + 2 h))', () => {
  it('meetings exactly 2 hours apart do not overlap; one minute less does', () => {
    expect(overlaps(START, '2026-12-15T20:30:00.000Z')).toBe(false);
    expect(overlaps('2026-12-15T16:30:00.000Z', START)).toBe(false);
    expect(overlaps(START, '2026-12-15T20:29:00.000Z')).toBe(true);
    expect(overlaps('2026-12-15T16:31:00.000Z', START)).toBe(true);
    expect(overlaps(START, START)).toBe(true);
  });
});

describe('joinBlocker', () => {
  const now = at('2026-12-11T10:00:00Z');

  it('allows a fourth slot only while fewer than 3 meetings are upcoming or current', () => {
    expect(MAX_UPCOMING_MEETINGS).toBe(3);
    const two = ['2026-12-12T09:00:00.000Z', '2026-12-13T09:00:00.000Z'];
    expect(joinBlocker(two, START, now)).toBeNull();
    const three = [...two, '2026-12-14T09:00:00.000Z'];
    expect(joinBlocker(three, START, now)).toBe('limit');
  });

  it('does not count past meetings toward the limit or the overlap', () => {
    const past = ['2026-12-01T09:00:00.000Z', '2026-12-02T09:00:00.000Z', '2026-12-11T07:59:00Z'];
    expect(joinBlocker(past, START, now)).toBeNull();
    // Started 1 h ago: still current, so it counts.
    expect(joinBlocker([...past.slice(0, 2), '2026-12-11T09:00:00Z'], START, now)).toBeNull();
    expect(
      joinBlocker(
        ['2026-12-11T09:00:00Z', '2026-12-12T09:00:00Z', '2026-12-13T09:00:00Z'],
        START,
        now,
      ),
    ).toBe('limit');
  });

  it('refuses a time that overlaps one of theirs, accepts one exactly 2 hours away', () => {
    expect(joinBlocker(['2026-12-15T17:00:00.000Z'], START, now)).toBe('overlap');
    expect(joinBlocker(['2026-12-15T16:30:00.000Z'], START, now)).toBeNull();
    expect(joinBlocker(['2026-12-15T20:30:00.000Z'], START, now)).toBeNull();
  });
});
