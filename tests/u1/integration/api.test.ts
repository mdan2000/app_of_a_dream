import { describe } from 'vitest';
import { prisma } from '@/lib/db';
import { slotToRow, toParticipant } from '@/modules/identity/repository';
import { prismaStores } from '@/stubs/register';
import { apiBehaviour } from '../suites/api-suite';

describe('API route handlers on real Postgres (C8)', () => {
  apiBehaviour({
    stores: () => prismaStores(),
    addApprover: async (email, passwordHash) => {
      await prisma.approverAccount.create({ data: { email, displayName: 'Ana', passwordHash } });
    },
    addVenue: (venue) => prisma.venue.create({ data: venue }) as never,
    addParticipant: async ({ freeSlots, participantId: _id, createdAt: _c, ...fields }) =>
      toParticipant(
        await prisma.participant.create({
          data: { ...fields, freeSlots: (freeSlots ?? []).map(slotToRow) },
        }),
      ),
  });
});
