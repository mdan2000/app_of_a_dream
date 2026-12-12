import { randomUUID } from 'node:crypto';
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
    tickets: world.tickets,
    invitations: world.invitations,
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
    addMeeting: async (input) => {
      const groupId = `meeting-${world.groups.length + 1}`;
      const approved = input.ticketStatus !== 'pending';
      world.groups.push({
        groupId,
        city: 'Madrid',
        memberIds: input.memberIds,
        sharedSlot: 'weekday-evening',
        slotDateTime: input.slotDateTime,
        budgetCap: 10,
        reason: 'Added by the test',
        status: input.ticketStatus,
        roundId: null,
        createdAt: new Date(),
      });
      const ticketId = randomUUID();
      world.tickets.push({
        ticketId,
        groupId,
        venueId: null,
        status: input.ticketStatus,
        createdAt: new Date(),
        approvedAt: approved ? (input.approvedAt ?? new Date()) : undefined,
      });
      if (approved) {
        for (const participantId of input.memberIds) {
          const removed = input.removed?.includes(participantId) ?? false;
          const no = removed || (input.declined?.includes(participantId) ?? false);
          const yes = input.accepted?.includes(participantId) ?? false;
          world.invitations.push({
            invitationId: randomUUID(),
            ticketId,
            participantId,
            response: no ? 'no' : yes ? 'yes' : null,
            createdAt: new Date(),
            removedAt: removed ? new Date() : undefined,
          });
        }
      }
      return groupId;
    },
  };
}
