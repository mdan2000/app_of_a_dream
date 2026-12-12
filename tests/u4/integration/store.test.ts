import { describe } from 'vitest';
import { prisma } from '@/lib/db';
import { toParticipant } from '@/modules/identity/repository';
import { PrismaMeetingsStore } from '@/modules/meetings/prisma-store';
import { meetingsStoreBehaviour, type MeetingsWorld } from '../suites/store-suite';

let counter = 0;

function prismaWorld(): MeetingsWorld {
  return {
    store: new PrismaMeetingsStore(prisma),
    addParticipant: async (name) => {
      counter += 1;
      return toParticipant(
        await prisma.participant.create({ data: { name, email: `${name}-${counter}@x.test` } }),
      );
    },
    addVenue: (venue) => prisma.venue.create({ data: venue }) as never,
    moveParticipant: async (participantId, city) => {
      await prisma.participant.update({ where: { participantId }, data: { city } });
    },
    addGroup: async (memberIds, overrides = {}) =>
      (
        await prisma.matchGroup.create({
          data: {
            city: overrides.city ?? 'Madrid',
            memberIds,
            sharedSlot: 'weekday_evening',
            slotDateTime: new Date(overrides.slotDateTime ?? '2026-12-15T18:30:00.000Z'),
            budgetCap: overrides.budgetCap ?? 10,
            reason: 'You share evenings',
            status: overrides.status ?? 'pending',
          },
        })
      ).groupId,
  };
}

describe('MeetingsStore on real Postgres (migration 20261212160000_u4_meetings)', () => {
  meetingsStoreBehaviour(prismaWorld);
});
