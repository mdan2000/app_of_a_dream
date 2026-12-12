import { describe, expect, it } from 'vitest';
import type { Participant } from '@/contracts/identity';
import { ValidationError } from '@/lib/errors';
import { nextRoute } from '@/modules/identity/routing';
import {
  assertChannelAllowed,
  isEligible,
  isProfileComplete,
  resolveProfileSource,
  validatePatch,
  validateSignIn,
} from '@/modules/identity/rules';
import { MemoryIdentityRepository } from '../fakes/memory-identity-repo';
import { identityBehaviour } from '../suites/identity-suite';

const base: Participant = {
  participantId: 'p1',
  name: 'Ana',
  email: 'ana@example.com',
  city: 'Madrid',
  interestsGoals: 'x',
  helpWith: null,
  comfortLevel: 3,
  preferredGroupSize: 'medium',
  freeSlots: ['weekday-evening'],
  budgetMax: 10,
  invitationChannel: 'app',
  profileSource: 'chat',
  profileStatus: 'complete',
  isSimulated: false,
  datasetTag: null,
  createdAt: new Date(),
  pausedAt: null,
};

describe('Identity rules (pure)', () => {
  it('BR1.3 validates and normalises sign-in input', () => {
    expect(validateSignIn({ name: ' Ana ', email: ' ANA@Example.com ' })).toEqual({
      name: 'Ana',
      email: 'ana@example.com',
    });
    expect(() => validateSignIn({ name: '', email: 'a@b.co' })).toThrow('Enter your name');
    expect(() => validateSignIn({ name: 'Ana', email: 'ana@' })).toThrow(
      'Enter a valid email, like ana@example.com',
    );
    expect(() => validateSignIn({ name: 'x'.repeat(80), email: 'a@b.co' })).not.toThrow();
  });

  it('BR1.8 completeness needs every part; eligibility also needs a demo city', () => {
    expect(isProfileComplete(base)).toBe(true);
    expect(isEligible(base)).toBe(true);
    expect(isProfileComplete({ ...base, freeSlots: [] })).toBe(false);
    expect(isProfileComplete({ ...base, budgetMax: null })).toBe(false);
    expect(isProfileComplete({ ...base, budgetMax: 0 })).toBe(true);
    expect(isProfileComplete({ ...base, city: 'Other' })).toBe(true);
    expect(isEligible({ ...base, city: 'Other' })).toBe(false);
  });

  it('BR1.9 source mapping and channel rule', () => {
    expect(resolveProfileSource('chat', true, 'agent', 'muse')).toBe('muse');
    expect(resolveProfileSource('chat', true, 'import')).toBe('import');
    expect(resolveProfileSource('chat', true, 'edit')).toBe('chat');
    expect(resolveProfileSource('dots', false, 'chat')).toBe('dots');
    expect(() => resolveProfileSource('chat', true, 'agent')).toThrow(ValidationError);
    expect(() => assertChannelAllowed('agent', 'chat')).toThrow(ValidationError);
    expect(() => assertChannelAllowed('agent', 'muse')).not.toThrow();
    expect(() => assertChannelAllowed('email', 'chat')).not.toThrow();
  });

  it('validates patch ranges and duplicate slots, naming the field', () => {
    const fieldOf = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return (e as ValidationError).field;
      }
      return null;
    };
    expect(fieldOf(() => validatePatch({ comfortLevel: 6 }))).toBe('comfortLevel');
    expect(fieldOf(() => validatePatch({ budgetMax: -1 }))).toBe('budgetMax');
    expect(
      fieldOf(() => validatePatch({ freeSlots: ['weekday-evening', 'weekday-evening'] })),
    ).toBe('freeSlots');
    expect(fieldOf(() => validatePatch({ interestsGoals: 'x'.repeat(2001) }))).toBe(
      'interestsGoals',
    );
    expect(fieldOf(() => validatePatch({ city: 'Paris' as never }))).toBe('city');
    expect(fieldOf(() => validatePatch({ comfortLevel: 1, budgetMax: 1000 }))).toBeNull();
  });

  it('BR1.2 routes by the first matching condition', () => {
    const fresh: Participant = {
      ...base,
      city: null,
      interestsGoals: null,
      comfortLevel: null,
      preferredGroupSize: null,
      freeSlots: [],
      budgetMax: null,
      profileStatus: 'incomplete',
    };
    expect(nextRoute(base, { state: 'invited', invitationId: 'i1' })).toBe('/invitation/i1');
    expect(nextRoute(base, { state: 'waiting' })).toBe('/me');
    expect(nextRoute({ ...fresh, profileSource: 'muse' }, { state: 'waiting' })).toBe(
      '/connect/agent',
    );
    expect(nextRoute({ ...fresh, budgetMax: 5 }, { state: 'waiting' })).toBe('/chat');
    expect(nextRoute(fresh, { state: 'waiting' })).toBe('/connect');
    expect(nextRoute(base, { state: 'invited' })).toBe('/me');
  });
});

describe('Identity service on the in-memory repository', () => {
  let memory: MemoryIdentityRepository;
  identityBehaviour({
    repo: () => {
      memory = new MemoryIdentityRepository();
      return memory;
    },
    addApprover: async (email, passwordHash) => {
      memory.approvers.set(email, { email, displayName: 'Ana', passwordHash });
    },
  });
});
