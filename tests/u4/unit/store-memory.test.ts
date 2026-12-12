import { describe } from 'vitest';
import { MemoryWorld } from '../../u1/fakes/memory-world';
import { meetingsStoreBehaviour, type MeetingsWorld } from '../suites/store-suite';

function memoryWorld(): MeetingsWorld {
  const world = new MemoryWorld();
  return {
    store: world,
    addParticipant: (name) =>
      world.addParticipant({
        name,
        email: `${name.toLowerCase()}-${world.participants.size}@x.test`,
      }),
    addVenue: (venue) => world.addVenue(venue),
    moveParticipant: async (participantId, city) => {
      world.participants.set(participantId, { ...world.participants.get(participantId)!, city });
    },
    addGroup: async (memberIds, overrides = {}) => {
      const groupId = `g${world.groups.length + 1}`;
      world.groups.push({
        groupId,
        city: overrides.city ?? 'Madrid',
        memberIds,
        sharedSlot: 'weekday-evening',
        slotDateTime: overrides.slotDateTime ?? '2026-12-15T18:30:00.000Z',
        budgetCap: overrides.budgetCap ?? 10,
        reason: 'You share evenings',
        status: overrides.status ?? 'pending',
        roundId: null,
        createdAt: new Date(),
      });
      return groupId;
    },
  };
}

describe('MeetingsStore (in-memory fake)', () => {
  meetingsStoreBehaviour(memoryWorld);
});
