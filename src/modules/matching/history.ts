/**
 * Fairness plan steps 1-3 and 5: who has had how many meetings, who already met whom, the order
 * in which people are placed (fewest meetings first, then longest waiting) and the greedy spread
 * that keeps people who met before apart. All of it is a soft preference: nothing here ever
 * drops a person (FR6.4).
 */
import type { AttendedMeeting, Candidate } from './types';

export interface MeetingHistory {
  /** Approved, not declined meetings per person (absent = 0). */
  meetingCount: Map<string, number>;
  /** The latest approval among each person's meetings (ISO). */
  lastApprovedAt: Map<string, string>;
  /** pairKey() of every two people who were in one such meeting together. */
  metBefore: Set<string>;
}

/** One key per unordered pair of participant ids. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function summarizeHistory(meetings: readonly AttendedMeeting[]): MeetingHistory {
  const history: MeetingHistory = {
    meetingCount: new Map(),
    lastApprovedAt: new Map(),
    metBefore: new Set(),
  };
  for (const { attendeeIds, approvedAt } of meetings) {
    attendeeIds.forEach((id, i) => {
      history.meetingCount.set(id, (history.meetingCount.get(id) ?? 0) + 1);
      const last = history.lastApprovedAt.get(id);
      if (last === undefined || approvedAt > last) history.lastApprovedAt.set(id, approvedAt);
      for (const other of attendeeIds.slice(i + 1)) history.metBefore.add(pairKey(id, other));
    });
  }
  return history;
}

/**
 * Adds each candidate's meeting count and since when they have waited: their last meeting's
 * approval, else when they signed up (`joinedAt`).
 */
export function withHistory(
  candidates: readonly Candidate[],
  history: MeetingHistory,
  joinedAt: (participantId: string) => string,
): Candidate[] {
  return candidates.map((c) => ({
    ...c,
    meetingCount: history.meetingCount.get(c.participantId) ?? 0,
    waitingSince: history.lastApprovedAt.get(c.participantId) ?? joinedAt(c.participantId),
  }));
}

/** Fewest meetings first, then whoever has waited longest; 0 keeps the order given. */
export function byPriority(a: Candidate, b: Candidate): number {
  const meetings = (a.meetingCount ?? 0) - (b.meetingCount ?? 0);
  if (meetings !== 0) return meetings;
  const since = a.waitingSince ?? '';
  const other = b.waitingSince ?? '';
  return since < other ? -1 : since > other ? 1 : 0;
}

/** A sorted copy (stable: equal people keep their order). */
export function priorityOrder<T extends Candidate>(candidates: readonly T[]): T[] {
  return [...candidates].sort(byPriority);
}

/**
 * Cuts people into parts of the given sizes (the first sum(sizes) people, in order). Each person
 * goes to the part with room where the fewest people already met them; on a tie the earliest
 * such part, so without history it is the plain cut in order. Greedy, O(n²) at worst.
 */
export function spread<T extends Candidate>(
  people: readonly T[],
  sizes: readonly number[],
  metBefore?: ReadonlySet<string>,
): T[][] {
  const parts: T[][] = sizes.map(() => []);
  const total = sizes.reduce((n, size) => n + size, 0);
  for (const person of people.slice(0, total)) {
    let best = -1;
    let bestScore = Infinity;
    parts.forEach((part, k) => {
      if (part.length >= sizes[k]!) return;
      const score =
        metBefore && metBefore.size > 0
          ? part.filter((m) => metBefore.has(pairKey(m.participantId, person.participantId))).length
          : 0;
      if (score < bestScore) {
        best = k;
        bestScore = score;
      }
    });
    parts[best]!.push(person);
  }
  return parts;
}

/** How many pairs inside these groups met before (fairness plan step 6). */
export function repeatPairs(
  groups: ReadonlyArray<readonly string[]>,
  metBefore: ReadonlySet<string> | undefined,
): number {
  if (!metBefore || metBefore.size === 0) return 0;
  let count = 0;
  for (const ids of groups) {
    ids.forEach((a, i) => {
      for (const b of ids.slice(i + 1)) if (metBefore.has(pairKey(a, b))) count += 1;
    });
  }
  return count;
}
