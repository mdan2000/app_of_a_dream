import { describe } from 'vitest';
import { FakeLlm } from '@/lib/llm/fake';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';
import { memoryMatchingWorld } from '../fakes/memory-matching-world';
import { matchingApiBehaviour } from '../suites/api-suite';

describe('Matching API route handlers on the in-memory stores (C8)', () => {
  let world: ReturnType<typeof memoryMatchingWorld>;
  matchingApiBehaviour({
    stores: () => {
      world = memoryMatchingWorld();
      return {
        identityRepo: world.identityRepo,
        matchingStore: world.store,
        venueLookup: world.venues,
        ticketStore: world.world,
        agentStore: new MemoryAgentStore(),
        llm: new FakeLlm(),
        pingDb: async () => true,
      };
    },
    addApprover: async (email, passwordHash) => {
      world.world.approvers.set(email, { email, displayName: 'Ana', passwordHash });
    },
    addVenue: (venue) => world.addVenue(venue),
    addParticipant: (fields) => world.addParticipant(fields),
  });
});
