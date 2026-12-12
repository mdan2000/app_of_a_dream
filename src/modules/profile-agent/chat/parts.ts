import type { Participant } from '@/contracts/identity';
import type { PartKey } from './phrases';

export type ProfileParts = Pick<
  Participant,
  'interestsGoals' | 'comfortLevel' | 'preferredGroupSize' | 'freeSlots' | 'budgetMax' | 'city'
>;

/** The five parts still empty, in conversation order (mirrors Identity's profileProgress). */
export function missingParts(p: ProfileParts): PartKey[] {
  const missing: PartKey[] = [];
  if (!p.interestsGoals || p.interestsGoals.trim() === '') missing.push('interests');
  if (p.comfortLevel === null || p.preferredGroupSize === null) missing.push('style');
  if (p.freeSlots.length === 0) missing.push('slots');
  if (p.budgetMax === null) missing.push('budget');
  if (p.city === null) missing.push('city');
  return missing;
}

/** The profile fields a part covers, used to tell the model what is missing. */
export const PART_FIELDS: Record<PartKey, string[]> = {
  interests: ['interestsGoals'],
  style: ['comfortLevel', 'preferredGroupSize'],
  slots: ['freeSlots'],
  budget: ['budgetMax'],
  city: ['city'],
};

export function savedFields(p: ProfileParts & Pick<Participant, 'helpWith'>) {
  return {
    interestsGoals: p.interestsGoals,
    helpWith: p.helpWith,
    comfortLevel: p.comfortLevel,
    preferredGroupSize: p.preferredGroupSize,
    freeSlots: p.freeSlots,
    budgetMax: p.budgetMax,
    city: p.city,
  };
}
