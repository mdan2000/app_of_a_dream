import { describe } from 'vitest';
import { prisma } from '@/lib/db';
import { PrismaAgentStore } from '@/modules/agent-gateway/prisma-store';
import { PrismaIdentityRepository, slotToRow, toParticipant } from '@/modules/identity/repository';
import { PrismaMatchingStore } from '@/modules/matching/prisma-store';
import { PrismaMeetingsStore } from '@/modules/meetings/prisma-store';
import { PrismaVenueLookup } from '@/modules/meetings/venues';
import { stubsBehaviour } from '../suites/stubs-suite';

describe('Skeleton stubs on real Postgres (W3, W4)', () => {
  stubsBehaviour(() => ({
    identityRepo: new PrismaIdentityRepository(prisma),
    matchingStore: new PrismaMatchingStore(prisma),
    venueLookup: new PrismaVenueLookup(prisma),
    ticketStore: new PrismaMeetingsStore(prisma),
    agentStore: new PrismaAgentStore(prisma),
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
