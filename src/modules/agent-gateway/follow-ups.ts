/**
 * FR3.3: one fixed, plain question per missing profile field, in English (agents work in their
 * own language and translate). `answer_questions` maps the answers back through extraction.
 */
import type { Participant } from '@/contracts/identity';
import { PROFILE_FIELDS, type ProfileField } from './types';

export const FOLLOW_UP_QUESTIONS: Record<ProfileField, string> = {
  interestsGoals:
    'What is the person into, and what are they hoping to get from meeting new people?',
  comfortLevel: 'How comfortable is the person meeting strangers, from 1 (not at all) to 5 (very)?',
  preferredGroupSize: 'Does the person prefer a small, medium or large group?',
  freeSlots:
    'When is the person usually free: weekday or weekend, and morning, afternoon or evening?',
  budgetMax: 'What is the most the person wants to spend per meeting, in whole euros?',
  city: 'The demo runs in Madrid, Barcelona, Valencia and Sevilla. Which city does the person live in?',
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
