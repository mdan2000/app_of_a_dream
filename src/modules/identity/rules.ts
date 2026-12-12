import {
  CITY_VALUES,
  GROUP_SIZES,
  INVITATION_CHANNELS,
  SLOTS,
  isDemoCity,
  type AgentType,
  type InvitationChannel,
  type Participant,
  type ProfilePatch,
  type ProfileSource,
  type UpdateSource,
} from '@/contracts/identity';
import { ValidationError } from '@/lib/errors';

export const MESSAGES = {
  name: 'Enter your name',
  email: 'Enter a valid email, like ana@example.com',
  agentChannel: 'Invitations through an agent need a connected agent',
} as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const NAME_MAX = 80;

/** BR1.3: name 1-80 characters (trimmed), a valid email (trimmed, lower-cased). */
export function validateSignIn(input: { name: string; email: string }): {
  name: string;
  email: string;
} {
  const name = input.name.trim();
  if (name.length === 0 || name.length > NAME_MAX) throw new ValidationError('name', MESSAGES.name);
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    throw new ValidationError('email', MESSAGES.email);
  }
  return { name, email };
}

function checkText(field: keyof ProfilePatch, value: unknown, max: number): void {
  if (value === undefined || value === null) return;
  if (typeof value !== 'string' || value.length > max) {
    throw new ValidationError(field, `${field} must be text of at most ${max} characters`);
  }
}

function checkInt(field: keyof ProfilePatch, value: unknown, min: number, max: number): void {
  if (value === undefined || value === null) return;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new ValidationError(field, `${field} must be a whole number from ${min} to ${max}`);
  }
}

function checkEnum(field: keyof ProfilePatch, value: unknown, allowed: readonly string[]): void {
  if (value === undefined || value === null) return;
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw new ValidationError(field, `${field} must be one of ${allowed.join(', ')}`);
  }
}

/** Entity constraints from entities.md, enforced inside Identity whatever the caller. */
export function validatePatch(patch: ProfilePatch): void {
  // Fairness plan step 8: only the person, on S5, can take a break (never chat, edit or agents).
  for (const key of ['pausedAt', 'paused']) {
    if ((patch as Record<string, unknown>)[key] !== undefined) {
      throw new ValidationError(key, 'Only you can change this, on your page');
    }
  }
  checkEnum('city', patch.city, CITY_VALUES);
  checkText('interestsGoals', patch.interestsGoals, 2000);
  checkText('helpWith', patch.helpWith, 1000);
  checkInt('comfortLevel', patch.comfortLevel, 1, 5);
  checkEnum('preferredGroupSize', patch.preferredGroupSize, GROUP_SIZES);
  checkInt('budgetMax', patch.budgetMax, 0, 1000);
  if (patch.invitationChannel !== undefined) {
    checkEnum('invitationChannel', patch.invitationChannel, INVITATION_CHANNELS);
  }
  if (patch.freeSlots !== undefined) {
    if (!Array.isArray(patch.freeSlots)) {
      throw new ValidationError('freeSlots', 'freeSlots must be a list');
    }
    for (const slot of patch.freeSlots) checkEnum('freeSlots', slot, SLOTS);
    if (new Set(patch.freeSlots).size !== patch.freeSlots.length) {
      throw new ValidationError('freeSlots', 'freeSlots must not repeat a slot');
    }
  }
}

type ProfileParts = Pick<
  Participant,
  'interestsGoals' | 'comfortLevel' | 'preferredGroupSize' | 'freeSlots' | 'budgetMax' | 'city'
>;

/** BR1.8: every required part set (any city, Other included). */
export function isProfileComplete(p: ProfileParts): boolean {
  return (
    !!p.interestsGoals &&
    p.interestsGoals.trim() !== '' &&
    p.comfortLevel !== null &&
    p.preferredGroupSize !== null &&
    p.freeSlots.length > 0 &&
    p.budgetMax !== null &&
    p.city !== null
  );
}

/**
 * C8 progress "of 5": interests/goals; communication style (comfort + group size); free time;
 * budget; city.
 */
export function profileProgress(p: ProfileParts): number {
  return [
    !!p.interestsGoals && p.interestsGoals.trim() !== '',
    p.comfortLevel !== null && p.preferredGroupSize !== null,
    p.freeSlots.length > 0,
    p.budgetMax !== null,
    p.city !== null,
  ].filter(Boolean).length;
}

/** BR1.8: complete AND in one of the four demo cities. */
export function isEligible(p: ProfileParts): boolean {
  return isProfileComplete(p) && isDemoCity(p.city);
}

/** Any profile part has been set (BR1.2 condition 4; also "first write" for BR1.9). */
export function hasAnyProfilePart(p: ProfileParts & Pick<Participant, 'helpWith'>): boolean {
  return (
    p.interestsGoals !== null ||
    p.helpWith !== null ||
    p.comfortLevel !== null ||
    p.preferredGroupSize !== null ||
    p.freeSlots.length > 0 ||
    p.budgetMax !== null ||
    p.city !== null
  );
}

/** BR1.9: source is set on the first write only; edit never changes it. */
export function resolveProfileSource(
  current: ProfileSource,
  isFirstWrite: boolean,
  source: UpdateSource,
  agentType?: AgentType,
): ProfileSource {
  if (source === 'agent' && !agentType) {
    throw new ValidationError('agentType', 'An agent update must name the agent type');
  }
  if (!isFirstWrite || source === 'edit') return current;
  if (source === 'agent') return agentType!;
  return source;
}

/** BR1.9: the agent channel needs an agent-sourced profile. */
export function assertChannelAllowed(
  channel: InvitationChannel,
  profileSource: ProfileSource,
): void {
  if (channel === 'agent' && profileSource !== 'muse' && profileSource !== 'dots') {
    throw new ValidationError('invitationChannel', MESSAGES.agentChannel);
  }
}
