import bcrypt from 'bcryptjs';
import type { ProfilePatch } from '@/contracts/identity';

/** A complete profile in a demo city (every BR1.8 part set). */
export function completeProfile(overrides: ProfilePatch = {}): ProfilePatch {
  return {
    interestsGoals: 'Design, calm places and board games',
    comfortLevel: 3,
    preferredGroupSize: 'medium',
    freeSlots: ['weekday-evening'],
    budgetMax: 10,
    city: 'Madrid',
    ...overrides,
  };
}

export const TEST_APPROVER = { email: 'ana@team.test', password: 'correct horse battery staple' };

/** Hash at cost 4 for test speed (production seed uses cost 10). */
export function hashForTest(password: string): Promise<string> {
  return bcrypt.hash(password, 4);
}

let counter = 0;
export function uniqueEmail(prefix = 'person'): string {
  counter += 1;
  return `${prefix}${counter}@example.com`;
}
