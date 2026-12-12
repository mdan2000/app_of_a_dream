/** AC4.2.3: a group's slot becomes a concrete date and start time (moved from the round stub). */
import type { Slot } from '@/contracts/identity';

const TIME_OF_DAY: Record<string, [number, number]> = {
  morning: [10, 0],
  afternoon: [16, 0],
  evening: [19, 30],
};
const TIME_ZONE = 'Europe/Madrid';

/** Wall-clock parts of an instant in Madrid. */
function madridParts(instant: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    weekday: weekdays.indexOf(get('weekday')),
  };
}

/** The UTC instant of a Madrid wall-clock time. */
function madridToUtc(year: number, month: number, day: number, hour: number, minute: number): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const seen = madridParts(new Date(guess));
  const offset = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute) - guess;
  return new Date(guess - offset);
}

/**
 * W3 slotDateTime: the next calendar day after `now` matching the slot (weekday -> next Tuesday,
 * weekend -> next Saturday) at 10:00 / 16:00 / 19:30 Madrid time, as ISO-8601 UTC.
 */
export function nextSlotDateTime(slot: Slot, now: Date): string {
  const [kind, part] = slot.split('-') as ['weekday' | 'weekend', string];
  const target = kind === 'weekday' ? 2 : 6;
  const today = madridParts(now);
  let ahead = (target - today.weekday + 7) % 7;
  if (ahead === 0) ahead = 7;
  const date = new Date(Date.UTC(today.year, today.month - 1, today.day + ahead));
  const [hour, minute] = TIME_OF_DAY[part]!;
  return madridToUtc(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    hour,
    minute,
  ).toISOString();
}

/** AC4.2.3: of the shared slots, the one whose next date comes first. */
export function earliestSlot(
  slots: readonly Slot[],
  now: Date,
): { slot: Slot; slotDateTime: string } {
  if (slots.length === 0) throw new Error('earliestSlot needs at least one slot');
  return slots
    .map((slot) => ({ slot, slotDateTime: nextSlotDateTime(slot, now) }))
    .reduce((best, next) => (next.slotDateTime < best.slotDateTime ? next : best));
}
