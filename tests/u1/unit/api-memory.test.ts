import { describe } from 'vitest';
import { FakeLlm } from '@/lib/llm/fake';
import type { MemoryWorld } from '../fakes/memory-world';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { apiBehaviour } from '../suites/api-suite';

describe('API route handlers on the in-memory stores (C8)', () => {
  let world: MemoryWorld;
  apiBehaviour({
    stores: () => {
      const matching = memoryMatchingWorld();
      world = matching.world;
      return {
        identityRepo: world,
        matchingStore: matching.store,
        venueLookup: matching.venues,
        ticketStore: world,
        agentStore: new MemoryAgentStore(),
        llm: new FakeLlm(),
        pingDb: async () => true,
      };
    },
    addApprover: async (email, passwordHash) => {
      world.approvers.set(email, { email, displayName: 'Ana', passwordHash });
    },
    addVenue: (venue) => world.addVenue(venue),
    addParticipant: (fields) => world.addParticipant(fields),
  });
});
