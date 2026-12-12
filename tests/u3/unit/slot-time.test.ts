import { describe, expect, it } from 'vitest';
import { earliestSlot, nextSlotDateTime } from '@/modules/matching/slot-time';
import { FRIDAY } from '../factories';

describe('slotDateTime (AC4.2.3, moved from the skeleton round stub)', () => {
  it('weekday -> next Tuesday, weekend -> next Saturday at 10:00/16:00/19:30 Madrid time', () => {
    expect(nextSlotDateTime('weekday-evening', FRIDAY)).toBe('2026-12-15T18:30:00.000Z');
    expect(nextSlotDateTime('weekday-morning', FRIDAY)).toBe('2026-12-15T09:00:00.000Z');
    expect(nextSlotDateTime('weekend-afternoon', FRIDAY)).toBe('2026-12-12T15:00:00.000Z');
    // On a Tuesday, "next Tuesday" is a week later.
    expect(nextSlotDateTime('weekday-evening', new Date('2026-12-15T08:00:00Z'))).toBe(
      '2026-12-22T18:30:00.000Z',
    );
    // Summer time (CEST, UTC+2).
    expect(nextSlotDateTime('weekend-morning', new Date('2026-07-01T10:00:00Z'))).toBe(
      '2026-07-04T08:00:00.000Z',
    );
  });

  it('picks the shared slot that comes first in time', () => {
    // On a Friday, Saturday morning comes before Tuesday evening.
    expect(earliestSlot(['weekday-evening', 'weekend-morning'], FRIDAY)).toEqual({
      slot: 'weekend-morning',
      slotDateTime: '2026-12-12T09:00:00.000Z',
    });
    expect(earliestSlot(['weekday-evening', 'weekday-morning'], FRIDAY)).toEqual({
      slot: 'weekday-morning',
      slotDateTime: '2026-12-15T09:00:00.000Z',
    });
  });

  it('refuses an empty slot list', () => {
    expect(() => earliestSlot([], FRIDAY)).toThrow();
  });
});
