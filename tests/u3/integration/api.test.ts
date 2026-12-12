import { describe } from 'vitest';
import { prisma } from '@/lib/db';
import { prismaStores } from '@/stubs/register';
import { matchingApiBehaviour } from '../suites/api-suite';
import { prismaMatchingWorld } from './prisma-world';

describe('Matching API route handlers on real Postgres (C8)', () => {
  const world = prismaMatchingWorld();
  matchingApiBehaviour({
    stores: () => prismaStores(),
    addApprover: async (email, passwordHash) => {
      await prisma.approverAccount.create({ data: { email, displayName: 'Ana', passwordHash } });
    },
    addVenue: (venue) => world.addVenue(venue),
    addParticipant: (fields) => world.addParticipant(fields),
  });
});
