import { MemoryWorld } from '../../u1/fakes/memory-world';
import type { MatchingWorld } from '../suites/world';
import { MemoryMatchingStore, MemoryVenueLookup } from './memory-matching-store';

/** The U1 in-memory world (people, tickets, venues) plus the U3 matching store over it. */
export function memoryMatchingWorld(): MatchingWorld & { world: MemoryWorld } {
  const world = new MemoryWorld();
  const store = new MemoryMatchingStore({
    groups: world.groups,
    hasTicket: (groupId) => world.tickets.some((t) => t.groupId === groupId),
    ticketStatus: (groupId) => world.tickets.find((t) => t.groupId === groupId)?.status ?? null,
  });
  return {
    world,
    identityRepo: world,
    store,
    venues: new MemoryVenueLookup(world.venues),
    addParticipant: (fields) => world.addParticipant(fields),
    addVenue: (venue) => world.addVenue(venue),
    createTicket: (groupId) => world.createTicketIfAbsent(groupId),
    listGroups: async () => world.groups.map(({ createdAt: _c, ...g }) => ({ ...g })),
    addGroup: async ({ memberIds, sharedSlot, slotDateTime, status = 'pending' }) => {
      const groupId = `added-${world.groups.length + 1}`;
      world.groups.push({
        groupId,
        city: 'Madrid',
        memberIds,
        sharedSlot,
        slotDateTime,
        budgetCap: 10,
        reason: 'Added by the test',
        status,
        roundId: null,
        createdAt: new Date(),
      });
      await world.createTicketIfAbsent(groupId);
      return groupId;
    },
  };
}
