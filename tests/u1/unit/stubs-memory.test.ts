import { describe } from 'vitest';
import { MemoryWorld } from '../fakes/memory-world';
import { stubsBehaviour } from '../suites/stubs-suite';

describe('Skeleton stubs on the in-memory stores (W3, W4)', () => {
  stubsBehaviour(() => {
    const world = new MemoryWorld();
    return {
      identityRepo: world,
      roundStore: world,
      ticketStore: world,
      addParticipant: (fields) => world.addParticipant(fields),
      addVenue: (venue) => world.addVenue(venue),
      countInvitations: async (ticketId) =>
        world.invitations.filter((i) => i.ticketId === ticketId).length,
    };
  });
});
