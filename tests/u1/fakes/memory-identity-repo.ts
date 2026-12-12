import { randomUUID } from 'node:crypto';
import type { City, Participant } from '@/contracts/identity';
import {
  normalizeEmail,
  type ApproverRecord,
  type IdentityRepository,
  type ProfileWrite,
} from '@/modules/identity/repository';

/** In-memory IdentityRepository for fast unit runs of the Identity behaviour suite. */
export class MemoryIdentityRepository implements IdentityRepository {
  readonly participants = new Map<string, Participant>();
  readonly approvers = new Map<string, ApproverRecord>();

  async findParticipantByEmail(email: string) {
    const wanted = normalizeEmail(email);
    return [...this.participants.values()].find((p) => p.email === wanted) ?? null;
  }

  async findParticipantById(participantId: string) {
    return this.participants.get(participantId) ?? null;
  }

  async createParticipant(input: { name: string; email: string }) {
    const email = normalizeEmail(input.email);
    if (await this.findParticipantByEmail(email)) throw new Error('unique violation: email');
    const participant: Participant = {
      participantId: randomUUID(),
      name: input.name.trim(),
      email,
      city: null,
      interestsGoals: null,
      helpWith: null,
      comfortLevel: null,
      preferredGroupSize: null,
      freeSlots: [],
      budgetMax: null,
      invitationChannel: 'app',
      profileSource: 'chat',
      profileStatus: 'incomplete',
      isSimulated: false,
      datasetTag: null,
      createdAt: new Date(),
      pausedAt: null,
    };
    this.participants.set(participant.participantId, participant);
    return participant;
  }

  async saveProfile(participantId: string, write: ProfileWrite) {
    const current = this.participants.get(participantId);
    if (!current) throw new Error('record not found');
    const next = { ...current } as Record<string, unknown>;
    for (const [key, value] of Object.entries(write)) if (value !== undefined) next[key] = value;
    this.participants.set(participantId, next as unknown as Participant);
    return next as unknown as Participant;
  }

  async setPaused(participantId: string, pausedAt: Date | null) {
    const current = this.participants.get(participantId);
    if (!current) throw new Error('record not found');
    const next = { ...current, pausedAt };
    this.participants.set(participantId, next);
    return next;
  }

  async listCompleteInCity(city: City) {
    return [...this.participants.values()].filter(
      (p) => p.city === city && p.profileStatus === 'complete',
    );
  }

  async findApprover(email: string) {
    return this.approvers.get(normalizeEmail(email)) ?? null;
  }
}
