import { describe } from 'vitest';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { stubsBehaviour } from '../suites/stubs-suite';

describe('Skeleton stubs on the in-memory stores (W3, W4)', () => {
  stubsBehaviour(() => {
    const matching = memoryMatchingWorld();
    const { world } = matching;
    return {
      identityRepo: world,
      matchingStore: matching.store,
      venueLookup: matching.venues,
      ticketStore: world,
      agentStore: new MemoryAgentStore(),
      addParticipant: (fields) => world.addParticipant(fields),
      addVenue: (venue) => world.addVenue(venue),
      countInvitations: async (ticketId) =>
        world.invitations.filter((i) => i.ticketId === ticketId).length,
    };
  });
});
