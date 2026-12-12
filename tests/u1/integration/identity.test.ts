import { describe } from 'vitest';
import { prisma } from '@/lib/db';
import { PrismaIdentityRepository } from '@/modules/identity/repository';
import { identityBehaviour } from '../suites/identity-suite';

describe('Identity on real Postgres (C2, BR1.1-BR1.11)', () => {
  identityBehaviour({
    repo: () => new PrismaIdentityRepository(prisma),
    addApprover: async (email, passwordHash) => {
      await prisma.approverAccount.create({ data: { email, displayName: 'Ana', passwordHash } });
    },
  });
});
