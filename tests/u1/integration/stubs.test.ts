import { describe } from 'vitest';
import { prisma } from '@/lib/db';
import { PrismaIdentityRepository, slotToRow, toParticipant } from '@/modules/identity/repository';
import { PrismaRoundStubStore } from '@/stubs/round-stub';
import { PrismaTicketStubStore } from '@/stubs/ticket-stub';
import { stubsBehaviour } from '../suites/stubs-suite';

describe('Skeleton stubs on real Postgres (W3, W4)', () => {
  stubsBehaviour(() => ({
    identityRepo: new PrismaIdentityRepository(prisma),
    roundStore: new PrismaRoundStubStore(prisma),
    ticketStore: new PrismaTicketStubStore(prisma),
    addParticipant: async ({ freeSlots, participantId: _id, createdAt: _c, ...fields }) =>
      toParticipant(
        await prisma.participant.create({
          data: { ...fields, freeSlots: (freeSlots ?? []).map(slotToRow) },
        }),
      ),
    addVenue: (venue) => prisma.venue.create({ data: venue }) as never,
    countInvitations: (ticketId) => prisma.invitation.count({ where: { ticketId } }),
  }));
});
