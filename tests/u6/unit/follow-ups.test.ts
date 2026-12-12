import { describe, expect, it } from 'vitest';
import type { Participant } from '@/contracts/identity';
import {
  FOLLOW_UP_QUESTIONS,
  missingFields,
  questionsFor,
} from '@/modules/agent-gateway/follow-ups';
import { PROFILE_FIELDS } from '@/modules/agent-gateway/types';

type Parts = Pick<
  Participant,
  'interestsGoals' | 'comfortLevel' | 'preferredGroupSize' | 'freeSlots' | 'budgetMax' | 'city'
>;

const empty: Parts = {
  interestsGoals: null,
  comfortLevel: null,
  preferredGroupSize: null,
  freeSlots: [],
  budgetMax: null,
  city: null,
};

describe('follow-up questions (FR3.3)', () => {
  it('lists every field as missing for an empty profile, in a fixed order', () => {
    expect(missingFields(empty)).toEqual([...PROFILE_FIELDS]);
  });

  it('lists nothing for a complete profile (Other counts as a city)', () => {
    expect(
      missingFields({
        interestsGoals: 'Design',
        comfortLevel: 2,
        preferredGroupSize: 'small',
        freeSlots: ['weekend-morning'],
        budgetMax: 0,
        city: 'Other',
      }),
    ).toEqual([]);
  });

  it('treats blank interests as missing and a 0 EUR budget as filled', () => {
    expect(missingFields({ ...empty, interestsGoals: '  ', budgetMax: 0, city: 'Madrid' })).toEqual(
      ['interestsGoals', 'comfortLevel', 'preferredGroupSize', 'freeSlots'],
    );
  });

  it('asks one fixed, plain English question per missing field', () => {
    const questions = questionsFor(['budgetMax', 'city']);
    expect(questions).toEqual([FOLLOW_UP_QUESTIONS.budgetMax, FOLLOW_UP_QUESTIONS.city]);
    for (const field of PROFILE_FIELDS) {
      expect(FOLLOW_UP_QUESTIONS[field]).toMatch(/\?$/);
    }
    expect(FOLLOW_UP_QUESTIONS.city).toContain('Madrid, Barcelona, Valencia');
    expect(new Set(Object.values(FOLLOW_UP_QUESTIONS)).size).toBe(PROFILE_FIELDS.length);
  });

  it('addresses every question to the agent, about what it knows of the person', () => {
    for (const field of PROFILE_FIELDS) {
      expect(FOLLOW_UP_QUESTIONS[field]).toMatch(/^From what you know about them, /);
      expect(FOLLOW_UP_QUESTIONS[field]).not.toMatch(/the person/i);
    }
  });

  it('asks nothing when nothing is missing', () => {
    expect(questionsFor([])).toEqual([]);
  });
});
