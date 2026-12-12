import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db';
import { seed } from '../../../prisma/seed';

const config = {
  seedApproverEmail: 'Approver@Team.test',
  seedApproverPassword: 'a long random approver password',
  smokeApproverEmail: 'smoke@team.test',
  smokeApproverPassword: 'another long random password',
};

describe('W5 skeleton seed (real Postgres)', () => {
  it('is idempotent', async () => {
    await seed(prisma, config);
    await seed(prisma, config);
    expect(await prisma.approverAccount.count()).toBe(2);
    expect(await prisma.venue.count()).toBe(4);
    expect(await prisma.participant.count()).toBe(5);
  });

  it('stores the approver password hashed, email lower-cased', async () => {
    await seed(prisma, { ...config, smokeApproverEmail: null, smokeApproverPassword: null });
    const approver = await prisma.approverAccount.findUniqueOrThrow({
      where: { email: 'approver@team.test' },
    });
    expect(approver.passwordHash).not.toContain(config.seedApproverPassword);
    expect(await bcrypt.compare(config.seedApproverPassword, approver.passwordHash)).toBe(true);
    expect(await prisma.approverAccount.count()).toBe(1);
  });

  it('seeds one 0 EUR venue with a host in each demo city', async () => {
    await seed(prisma, config);
    const venues = await prisma.venue.findMany({ orderBy: { city: 'asc' } });
    expect(venues.map((v) => v.city).sort()).toEqual([
      'Barcelona',
      'Madrid',
      'Sevilla',
      'Valencia',
    ]);
    for (const venue of venues) {
      expect(venue.pricePerPerson).toBe(0);
      expect(venue.hostName.length).toBeGreaterThan(0);
    }
  });

  it('seeds 5 complete simulated Madrid participants with the skeleton profile', async () => {
    await seed(prisma, config);
    const people = await prisma.participant.findMany();
    expect(people).toHaveLength(5);
    for (const p of people) {
      expect(p).toMatchObject({
        city: 'Madrid',
        freeSlots: ['weekday_evening'],
        budgetMax: 10,
        comfortLevel: 3,
        preferredGroupSize: 'medium',
        isSimulated: true,
        datasetTag: 'skeleton',
        profileStatus: 'complete',
      });
      expect(p.interestsGoals).toBeTruthy();
    }
  });
});
