import { describe } from 'vitest';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { MemoryAgentStore } from '../fakes/memory-agent-store';
import { agentApiBehaviour } from '../suites/api-suite';

describe('Agent gateway routes on the in-memory stores (C6, C8)', () => {
  let world: ReturnType<typeof memoryMatchingWorld>;
  agentApiBehaviour({
    stores: () => {
      world = memoryMatchingWorld();
      return {
        identityRepo: world.identityRepo,
        matchingStore: world.store,
        venueLookup: world.venues,
        ticketStore: world.world,
        agentStore: new MemoryAgentStore(),
        pingDb: async () => true,
      };
    },
    addApprover: async (email, passwordHash) => {
      world.world.approvers.set(email, { email, displayName: 'Ana', passwordHash });
    },
  });
});
