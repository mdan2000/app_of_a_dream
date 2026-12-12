import { describe } from 'vitest';
import { prisma } from '@/lib/db';
import { prismaStores } from '@/stubs/register';
import { agentApiBehaviour } from '../suites/api-suite';

describe('Agent gateway routes on real Postgres (C6, C8)', () => {
  agentApiBehaviour({
    stores: () => prismaStores(),
    addApprover: async (email, passwordHash) => {
      await prisma.approverAccount.create({ data: { email, displayName: 'Ana', passwordHash } });
    },
  });
});
