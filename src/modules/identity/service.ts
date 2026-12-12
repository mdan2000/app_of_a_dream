import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  isDemoCity,
  type ApproverSession,
  type City,
  type IdentityPort,
  type Participant,
  type Session,
  type UpdateProfileInput,
} from '@/contracts/identity';
import type { Status } from '@/contracts/status';
import { isUniqueViolation } from '@/lib/db';
import { Forbidden, NotFound } from '@/lib/errors';
import { publish } from '@/lib/events';
import type { IdentityRepository } from './repository';
import { nextRoute } from './routing';
import {
  assertChannelAllowed,
  hasAnyProfilePart,
  isEligible,
  isProfileComplete,
  resolveProfileSource,
  validatePatch,
  validateSignIn,
} from './rules';

/** Reads the merged participant status (W4); Identity never reads other units' tables. */
export interface StatusReader {
  getStatus(participantId: string): Promise<Status>;
}

export interface IdentityServiceDeps {
  repo: IdentityRepository;
  status: StatusReader;
  /** Business clock (when a break started). */
  now?: () => Date;
}

/**
 * Compared against when the approver email is unknown, so unknown emails and wrong passwords
 * cost the same bcrypt work (security-design): a cost-10 hash of a random value nobody knows.
 */
let dummyHash: Promise<string> | null = null;
function getDummyHash(): Promise<string> {
  dummyHash ??= bcrypt.hash(randomBytes(16).toString('hex'), 10);
  return dummyHash;
}

export class IdentityService implements IdentityPort {
  constructor(private readonly deps: IdentityServiceDeps) {}

  /** BR1.1 / BR1.2 / BR1.3: create for a new email, resume for a known one. */
  async signInParticipant(input: { name: string; email: string }): Promise<Participant> {
    const { name, email } = validateSignIn(input);
    const existing = await this.deps.repo.findParticipantByEmail(email);
    if (existing) return existing;
    try {
      return await this.deps.repo.createParticipant({ name, email });
    } catch (error) {
      // Two sign-ins racing with the same new email: the other one created it.
      if (isUniqueViolation(error)) {
        const created = await this.deps.repo.findParticipantByEmail(email);
        if (created) return created;
      }
      throw error;
    }
  }

  /** BR1.2: where a (re)signed-in participant continues. */
  async routeFor(participant: Participant): Promise<string> {
    const status = await this.deps.status.getStatus(participant.participantId);
    return nextRoute(participant, status);
  }

  /** BR1.5: same answer and same work for unknown email and wrong password. */
  async verifyApprover(input: {
    email: string;
    password: string;
  }): Promise<ApproverSession | 'denied'> {
    const account = await this.deps.repo.findApprover(input.email);
    const ok = await bcrypt.compare(
      input.password,
      account?.passwordHash ?? (await getDummyHash()),
    );
    if (!account || !ok) return 'denied';
    return { role: 'approver', email: account.email };
  }

  /** BR1.6 / BR1.11 */
  requireApprover(session: Session | null): ApproverSession {
    if (!session || session.role !== 'approver') throw new Forbidden();
    return { role: 'approver', email: session.subjectId };
  }

  /** BR1.11 */
  async getParticipant(participantId: string): Promise<Participant> {
    const participant = await this.deps.repo.findParticipantById(participantId);
    if (!participant) throw new NotFound('Participant not found');
    return participant;
  }

  /** BR1.8 / BR1.9 */
  async updateProfile(input: UpdateProfileInput): Promise<Participant> {
    validatePatch(input.patch);
    const before = await this.getParticipant(input.participantId);

    const profileSource = resolveProfileSource(
      before.profileSource,
      !hasAnyProfilePart(before),
      input.source,
      input.agentType,
    );
    const merged: Participant = { ...before, ...definedOnly(input.patch), profileSource };
    assertChannelAllowed(merged.invitationChannel, profileSource);
    const profileStatus = isProfileComplete(merged) ? 'complete' : 'incomplete';

    const after = await this.deps.repo.saveProfile(input.participantId, {
      ...input.patch,
      profileSource,
      profileStatus,
    });

    // Newly complete, or complete and moved to another demo city: matching takes them there.
    const movedCity = isEligible(before) && before.city !== after.city;
    if (isEligible(after) && (!isEligible(before) || movedCity) && isDemoCity(after.city)) {
      await publish('profile.completed', { participantId: after.participantId, city: after.city });
    }
    return after;
  }

  /**
   * Fairness plan step 8: the person's own "Taking a break" switch (S5 only; a profile update
   * can never change it). Pausing again keeps the first time; resuming takes effect at once.
   */
  async setPaused(participantId: string, paused: boolean): Promise<Participant> {
    const before = await this.getParticipant(participantId);
    if (paused && before.pausedAt) return before;
    if (!paused && !before.pausedAt) return before;
    return this.deps.repo.setPaused(
      participantId,
      paused ? (this.deps.now?.() ?? new Date()) : null,
    );
  }

  /** BR1.10: complete + that demo city; Matching filters out grouped and paused people. */
  async listEligible(city: City): Promise<Participant[]> {
    if (!isDemoCity(city)) return [];
    return this.deps.repo.listCompleteInCity(city);
  }
}

function definedOnly<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Partial<T>;
}
