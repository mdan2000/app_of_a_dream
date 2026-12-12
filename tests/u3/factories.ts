import type { Participant, Slot } from '@/contracts/identity';
import type { Candidate, GroupingContext } from '@/modules/matching/types';

let counter = 0;

/** A grouping candidate (one complete, ungrouped person) with sensible defaults. */
export function candidate(overrides: Partial<Candidate> = {}): Candidate {
  counter += 1;
  return {
    participantId: `p${counter}`,
    name: `Person ${counter}`,
    city: 'Madrid',
    interestsGoals: 'Coffee and board games',
    helpWith: null,
    comfortLevel: 3,
    preferredGroupSize: 'medium',
    freeSlots: ['weekday-evening'],
    budgetMax: 10,
    ...overrides,
  };
}

export function candidates(count: number, overrides: Partial<Candidate> = {}): Candidate[] {
  return Array.from({ length: count }, () => candidate(overrides));
}

export const CTX: GroupingContext = { minGroup: 3, maxGroup: 15, cheapestVenuePrice: 0 };

/** Fields for a complete, simulated participant in a demo city (world.addParticipant). */
export function simulatedPerson(
  name: string,
  email: string,
  overrides: Partial<Participant> = {},
): Partial<Participant> & { name: string; email: string } {
  return {
    name,
    email,
    city: 'Madrid',
    interestsGoals: 'Simulated person',
    comfortLevel: 3,
    preferredGroupSize: 'medium',
    freeSlots: ['weekday-evening'] as Slot[],
    budgetMax: 10,
    profileStatus: 'complete',
    isSimulated: true,
    datasetTag: 'u3-test',
    ...overrides,
  };
}

/** Friday 2026-12-11 10:00 UTC: the fixed clock the U1 suites also use. */
export const FRIDAY = new Date('2026-12-11T10:00:00Z');
