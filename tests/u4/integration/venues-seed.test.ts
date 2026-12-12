import { describe, expect, it } from 'vitest';
import { DEMO_CITIES } from '@/contracts/identity';
import { prisma } from '@/lib/db';
import { PrismaMeetingsStore } from '@/modules/meetings/prisma-store';
import { PrismaVenueLookup } from '@/modules/meetings/venues';
import { seed } from '../../../prisma/seed';

const config = {
  seedApproverEmail: 'approver@team.test',
  seedApproverPassword: 'a long random approver password',
  smokeApproverEmail: null,
  smokeApproverPassword: null,
};

describe('Seeded venues satisfy C4 (never empty) and AC5.2.1 on real Postgres', () => {
  it('every demo city offers a 0 EUR venue, so a budget cap of 0 still finds one', async () => {
    await seed(prisma, config);
    const lookup = new PrismaVenueLookup(prisma);
    const store = new PrismaMeetingsStore(prisma);
    for (const city of DEMO_CITIES) {
      const usable = await lookup.usableVenues({ city, budgetCap: 0 });
      expect(usable.length, city).toBeGreaterThan(0);
      expect(usable[0]!.hostName.length, city).toBeGreaterThan(0);
      expect((await store.venuesFor(city, 0)).map((v) => v.venueId)).toEqual(
        usable.map((v) => v.venueId),
      );
    }
  });
});
