import { describe, expect, it } from 'vitest';
import {
  budgetCap,
  byCity,
  checkGroup,
  hasUsableVenue,
  sharedSlots,
  slotCounts,
} from '@/modules/matching/filters';
import { CTX, candidate, candidates } from '../factories';

describe('hard filters (FR6.2, AC4.2.1)', () => {
  it('splits candidates by city', () => {
    const people = [
      candidate({ city: 'Madrid' }),
      candidate({ city: 'Sevilla' }),
      candidate({ city: 'Madrid' }),
    ];
    const split = byCity(people);
    expect(split.get('Madrid')).toHaveLength(2);
    expect(split.get('Sevilla')).toHaveLength(1);
    expect(split.has('Valencia')).toBe(false);
  });

  it('finds the slots every member shares, in the fixed slot order', () => {
    const shared = sharedSlots([
      candidate({ freeSlots: ['weekend-morning', 'weekday-evening', 'weekday-morning'] }),
      candidate({ freeSlots: ['weekday-evening', 'weekend-morning'] }),
    ]);
    expect(shared).toEqual(['weekday-evening', 'weekend-morning']);
    expect(sharedSlots([])).toEqual([]);
    expect(
      sharedSlots([
        candidate({ freeSlots: ['weekday-morning'] }),
        candidate({ freeSlots: ['weekend-evening'] }),
      ]),
    ).toEqual([]);
  });

  it('counts candidates per slot', () => {
    const counts = slotCounts([
      candidate({ freeSlots: ['weekday-evening', 'weekend-morning'] }),
      candidate({ freeSlots: ['weekday-evening'] }),
    ]);
    expect(counts.get('weekday-evening')).toBe(2);
    expect(counts.get('weekend-morning')).toBe(1);
    expect(counts.get('weekday-morning') ?? 0).toBe(0);
  });

  it('uses the lowest budget in the group as its cap', () => {
    expect(budgetCap([candidate({ budgetMax: 20 }), candidate({ budgetMax: 5 })])).toBe(5);
  });

  it('needs a venue priced at or under the cap', () => {
    expect(hasUsableVenue(10, 10)).toBe(true);
    expect(hasUsableVenue(10, 0)).toBe(true);
    expect(hasUsableVenue(9, 10)).toBe(false);
    expect(hasUsableVenue(10, null)).toBe(false);
  });

  it('accepts a valid group and names the first broken filter otherwise', () => {
    expect(checkGroup(candidates(3), CTX)).toBeNull();
    expect(checkGroup(candidates(2), CTX)).toBe('size');
    expect(checkGroup(candidates(16), CTX)).toBe('size');
    expect(checkGroup([...candidates(2), candidate({ city: 'Sevilla' })], CTX)).toBe('city');
    expect(checkGroup([...candidates(2), candidate({ freeSlots: ['weekend-morning'] })], CTX)).toBe(
      'no_shared_slot',
    );
    expect(
      checkGroup([...candidates(2), candidate({ budgetMax: 5 })], {
        ...CTX,
        cheapestVenuePrice: 8,
      }),
    ).toBe('no_venue');
  });
});
