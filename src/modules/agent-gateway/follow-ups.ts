/**
 * FR3.3: one fixed, plain question per missing profile field, in English (agents work in their
 * own language and translate). Each is addressed to the agent, which answers for the person. `answer_questions` maps the answers back through extraction.
 */
import { SLOTS, type Participant, type ProfilePatch } from '@/contracts/identity';
import { PROFILE_FIELDS, type ProfileField } from './types';

export const FOLLOW_UP_QUESTIONS: Record<ProfileField, string> = {
  interestsGoals:
    'From what you know about them, what are they into, and what are they hoping to get from meeting new people?',
  comfortLevel:
    'From what you know about them, how comfortable are they meeting strangers, from 1 (not at all) to 5 (very)?',
  preferredGroupSize:
    'From what you know about them, would they prefer a small, medium or large group?',
  freeSlots:
    'From what you know about them, when are they usually free: weekday or weekend, and morning, afternoon or evening?',
  budgetMax:
    'From what you know about them, what is the most they would want to spend per meeting, in whole euros?',
  city: 'From what you know about them, which city do they live in: Madrid, Barcelona, Valencia, Sevilla or another one?',
};

type Parts = Pick<Participant, ProfileField>;

function isFilled(parts: Parts, field: ProfileField): boolean {
  const value = parts[field];
  if (field === 'interestsGoals') return typeof value === 'string' && value.trim() !== '';
  if (field === 'freeSlots') return Array.isArray(value) && value.length > 0;
  return value !== null && value !== undefined;
}

/** The fields still empty, in the fixed PROFILE_FIELDS order (BR1.8 completeness). */
export function missingFields(parts: Parts): ProfileField[] {
  return PROFILE_FIELDS.filter((field) => !isFilled(parts, field));
}

export function questionsFor(fields: readonly ProfileField[]): string[] {
  return fields.map((field) => FOLLOW_UP_QUESTIONS[field]);
}

/** Default used for interests only when nothing at all is known about them. */
export const DEFAULT_INTERESTS = 'Open to meeting new people';

/**
 * Defaults for the fields still missing after the agent's answer round, so the profile completes.
 * The city is never defaulted: matching needs a real one (FR6.2).
 */
export const FIELD_DEFAULTS: Omit<Required<Pick<ProfilePatch, ProfileField>>, 'city'> = {
  interestsGoals: DEFAULT_INTERESTS,
  comfortLevel: 3,
  preferredGroupSize: 'medium',
  freeSlots: [...SLOTS],
  budgetMax: 0,
};

/** The defaults for the given missing fields (the city is skipped). */
export function defaultsFor(fields: readonly ProfileField[]): ProfilePatch {
  const patch: ProfilePatch = {};
  for (const field of fields) {
    if (field !== 'city') Object.assign(patch, { [field]: FIELD_DEFAULTS[field] });
  }
  return patch;
}

/** True while the field still holds the value its default gave it. */
export function stillDefault(parts: Parts, field: ProfileField): boolean {
  if (field === 'city') return false;
  const value = parts[field];
  const fallback = FIELD_DEFAULTS[field];
  if (Array.isArray(fallback)) {
    return (
      Array.isArray(value) &&
      value.length === fallback.length &&
      fallback.every((s) => (value as string[]).includes(s))
    );
  }
  return value === fallback;
}
