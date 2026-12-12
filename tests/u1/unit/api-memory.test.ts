import { describe } from 'vitest';
import { MemoryWorld } from '../fakes/memory-world';
import { apiBehaviour } from '../suites/api-suite';

describe('API route handlers on the in-memory stores (C8)', () => {
  let world: MemoryWorld;
  apiBehaviour({
    stores: () => {
      world = new MemoryWorld();
      return {
        identityRepo: world,
        roundStore: world,
        ticketStore: world,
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
