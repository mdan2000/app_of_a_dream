import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db';
import { PrismaIdentityRepository } from '@/modules/identity/repository';

const repo = new PrismaIdentityRepository(prisma);

describe('C1 schema (real Postgres)', () => {
  it('stores participant email lower-cased and trimmed through the repository', async () => {
    const created = await repo.createParticipant({ name: 'Ana', email: '  Ana@Example.COM ' });
    expect(created.email).toBe('ana@example.com');
    const row = await prisma.participant.findUnique({ where: { email: 'ana@example.com' } });
    expect(row?.participantId).toBe(created.participantId);
  });

  it('rejects a second participant with the same email', async () => {
    await repo.createParticipant({ name: 'Ana', email: 'ana@example.com' });
    await expect(
      prisma.participant.create({ data: { name: 'Other', email: 'ana@example.com' } }),
    ).rejects.toThrow();
  });

  it('defaults profile_status to incomplete, invitation_channel to app and profile_source to chat', async () => {
    const row = await prisma.participant.create({
      data: { name: 'Rafa', email: 'rafa@example.com' },
    });
    expect(row.profileStatus).toBe('incomplete');
    expect(row.invitationChannel).toBe('app');
    expect(row.profileSource).toBe('chat');
    expect(row.isSimulated).toBe(false);
    expect(row.freeSlots).toEqual([]);
  });

  it('stores free_slots as an array and maps slot names through the repository', async () => {
    const created = await repo.createParticipant({ name: 'Eva', email: 'eva@example.com' });
    const saved = await repo.saveProfile(created.participantId, {
      freeSlots: ['weekday-evening', 'weekend-morning'],
      profileStatus: 'incomplete',
    });
    expect(saved.freeSlots).toEqual(['weekday-evening', 'weekend-morning']);
    const again = await repo.findParticipantById(created.participantId);
    expect(again?.freeSlots).toEqual(['weekday-evening', 'weekend-morning']);
  });

  it('keeps approver_account email unique', async () => {
    await prisma.approverAccount.create({
      data: { email: 'ana@team.test', displayName: 'Ana', passwordHash: 'x' },
    });
    await expect(
      prisma.approverAccount.create({
        data: { email: 'ana@team.test', displayName: 'Ana 2', passwordHash: 'y' },
      }),
    ).rejects.toThrow();
  });

  it('round-trips match_group.member_ids', async () => {
    const group = await prisma.matchGroup.create({
      data: {
        city: 'Madrid',
        memberIds: ['p1', 'p2', 'p3'],
        sharedSlot: 'weekday_evening',
        slotDateTime: new Date('2026-12-15T19:30:00Z'),
        budgetCap: 10,
        reason: 'Skeleton match',
      },
    });
    const row = await prisma.matchGroup.findUniqueOrThrow({ where: { groupId: group.groupId } });
    expect(row.memberIds).toEqual(['p1', 'p2', 'p3']);
  });
});
