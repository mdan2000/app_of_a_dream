/** Meeting length and the time rules shared by U3 (rounds) and U4 (meetings). */

/** A meeting lasts 2 hours (meetings-manage plan, Definitions). */
export const MEETING_DURATION_MIN = 120;
export const MEETING_DURATION_MS = MEETING_DURATION_MIN * 60_000;

/** A person is in at most this many upcoming or current meetings (pending or approved). */
export const MAX_UPCOMING_MEETINGS = 3;

export type MeetingPhase = 'upcoming' | 'current' | 'past';

/** Upcoming before the start, current for the 2 hours after it, past from then on. */
export function meetingPhase(start: string, now: Date): MeetingPhase {
  const begins = new Date(start).getTime();
  if (now.getTime() < begins) return 'upcoming';
  return now.getTime() < begins + MEETING_DURATION_MS ? 'current' : 'past';
}

/** Two 2-hour meetings `[start, start + 2 h)` intersect; exactly 2 hours apart do not. */
export function overlaps(a: string, b: string): boolean {
  return Math.abs(new Date(a).getTime() - new Date(b).getTime()) < MEETING_DURATION_MS;
}

/**
 * Why a person cannot take a meeting at `start`, given the start times of the meetings they are
 * already in (pending or approved); null when they can. Past meetings do not count.
 */
export function joinBlocker(
  existingStarts: readonly string[],
  start: string,
  now: Date,
): 'limit' | 'overlap' | null {
  const live = existingStarts.filter((s) => meetingPhase(s, now) !== 'past');
  if (live.length >= MAX_UPCOMING_MEETINGS) return 'limit';
  return live.some((s) => overlaps(s, start)) ? 'overlap' : null;
}
