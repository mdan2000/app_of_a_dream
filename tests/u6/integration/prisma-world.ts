import { prisma } from '@/lib/db';
import { PrismaAgentStore } from '@/modules/agent-gateway/prisma-store';
import { PrismaIdentityRepository, slotToRow, toParticipant } from '@/modules/identity/repository';
import type { AgentWorld } from '../suites/world';

/** The U6 suites' world on the real test Postgres (tables truncated before each test). */
export function prismaAgentWorld(): AgentWorld {
  return {
    identityRepo: new PrismaIdentityRepository(prisma),
    agentStore: new PrismaAgentStore(prisma),
    addParticipant: async ({ freeSlots, participantId: _id, createdAt: _c, ...fields }) =>
      toParticipant(
        await prisma.participant.create({
          data: { ...fields, freeSlots: (freeSlots ?? []).map(slotToRow) },
        }),
      ),
  };
}
