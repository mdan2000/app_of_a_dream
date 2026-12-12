import type { Participant as ParticipantRow, PrismaClient, Slot as SlotRow } from '@prisma/client';
import { withDb } from '@/lib/db';
import type {
  City,
  Participant,
  ProfilePatch,
  ProfileSource,
  ProfileStatus,
  Slot,
} from '@/contracts/identity';

export interface ApproverRecord {
  email: string;
  displayName: string;
  passwordHash: string;
}

/** Everything a profile write may change. */
export interface ProfileWrite extends ProfilePatch {
  profileStatus: ProfileStatus;
  profileSource?: ProfileSource;
}

/** Identity's data access. Identity reads and writes only participant and approver_account. */
export interface IdentityRepository {
  findParticipantByEmail(email: string): Promise<Participant | null>;
  findParticipantById(participantId: string): Promise<Participant | null>;
  createParticipant(input: { name: string; email: string }): Promise<Participant>;
  saveProfile(participantId: string, write: ProfileWrite): Promise<Participant>;
  listCompleteInCity(city: City): Promise<Participant[]>;
  /** Fairness plan step 8: the person's own break switch (null = looking for meetings). */
  setPaused(participantId: string, pausedAt: Date | null): Promise<Participant>;
  findApprover(email: string): Promise<ApproverRecord | null>;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function slotToRow(slot: Slot): SlotRow {
  return slot.replace('-', '_') as SlotRow;
}

export function slotFromRow(slot: SlotRow): Slot {
  return slot.replace('_', '-') as Slot;
}

export function toParticipant(row: ParticipantRow): Participant {
  return {
    participantId: row.participantId,
    name: row.name,
    email: row.email,
    city: row.city,
    interestsGoals: row.interestsGoals,
    helpWith: row.helpWith,
    comfortLevel: row.comfortLevel,
    preferredGroupSize: row.preferredGroupSize,
    freeSlots: (row.freeSlots ?? []).map(slotFromRow),
    budgetMax: row.budgetMax,
    invitationChannel: row.invitationChannel,
    profileSource: row.profileSource,
    profileStatus: row.profileStatus,
    isSimulated: row.isSimulated,
    datasetTag: row.datasetTag,
    createdAt: row.createdAt,
    pausedAt: row.pausedAt,
  };
}

export class PrismaIdentityRepository implements IdentityRepository {
  constructor(private readonly db: PrismaClient) {}

  async findParticipantByEmail(email: string): Promise<Participant | null> {
    const row = await withDb(() =>
      this.db.participant.findUnique({ where: { email: normalizeEmail(email) } }),
    );
    return row ? toParticipant(row) : null;
  }

  async findParticipantById(participantId: string): Promise<Participant | null> {
    const row = await withDb(() => this.db.participant.findUnique({ where: { participantId } }));
    return row ? toParticipant(row) : null;
  }

  async createParticipant(input: { name: string; email: string }): Promise<Participant> {
    const row = await withDb(() =>
      this.db.participant.create({
        data: { name: input.name.trim(), email: normalizeEmail(input.email) },
      }),
    );
    return toParticipant(row);
  }

  async saveProfile(participantId: string, write: ProfileWrite): Promise<Participant> {
    const { freeSlots, ...rest } = write;
    const row = await withDb(() =>
      this.db.participant.update({
        where: { participantId },
        data: {
          ...rest,
          ...(freeSlots !== undefined ? { freeSlots: freeSlots.map(slotToRow) } : {}),
        },
      }),
    );
    return toParticipant(row);
  }

  async setPaused(participantId: string, pausedAt: Date | null): Promise<Participant> {
    const row = await withDb(() =>
      this.db.participant.update({ where: { participantId }, data: { pausedAt } }),
    );
    return toParticipant(row);
  }

  async listCompleteInCity(city: City): Promise<Participant[]> {
    const rows = await withDb(() =>
      this.db.participant.findMany({
        where: { city, profileStatus: 'complete' },
        orderBy: { createdAt: 'asc' },
      }),
    );
    return rows.map(toParticipant);
  }

  async findApprover(email: string): Promise<ApproverRecord | null> {
    return withDb(() =>
      this.db.approverAccount.findUnique({
        where: { email: normalizeEmail(email) },
        select: { email: true, displayName: true, passwordHash: true },
      }),
    );
  }
}
