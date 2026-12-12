import { prisma } from '@/lib/db';
import { slotToRow, toParticipant } from '@/modules/identity/repository';
import { PrismaIdentityRepository } from '@/modules/identity/repository';
import { PrismaMatchingStore, toStoredGroup } from '@/modules/matching/prisma-store';
import { PrismaVenueLookup } from '@/modules/meetings/venues';
import type { MatchingWorld } from '../suites/world';

/** The U3 suites' world on the real test Postgres (tables truncated before each test). */
export function prismaMatchingWorld(): MatchingWorld {
  return {
    identityRepo: new PrismaIdentityRepository(prisma),
    store: new PrismaMatchingStore(prisma),
    venues: new PrismaVenueLookup(prisma),
    addParticipant: async ({ freeSlots, participantId: _id, createdAt: _c, ...fields }) =>
      toParticipant(
        await prisma.participant.create({
          data: { ...fields, freeSlots: (freeSlots ?? []).map(slotToRow) },
        }),
      ),
    addVenue: (venue) => prisma.venue.create({ data: venue }) as never,
    createTicket: async (groupId) => {
      await prisma.meetingTicket.create({ data: { groupId } });
    },
    listGroups: async () =>
      (await prisma.matchGroup.findMany({ orderBy: { createdAt: 'asc' } })).map(toStoredGroup),
    addGroup: async ({ memberIds, sharedSlot, slotDateTime, status = 'pending' }) => {
      const { groupId } = await prisma.matchGroup.create({
        data: {
          city: 'Madrid',
          memberIds,
          sharedSlot: slotToRow(sharedSlot),
          slotDateTime: new Date(slotDateTime),
          budgetCap: 10,
          reason: 'Added by the test',
          status,
        },
      });
      await prisma.meetingTicket.create({ data: { groupId, status } });
      return groupId;
    },
    addMeeting: async (input) => {
      const approved = input.ticketStatus !== 'pending';
      const { groupId } = await prisma.matchGroup.create({
        data: {
          city: 'Madrid',
          memberIds: input.memberIds,
          sharedSlot: slotToRow('weekday-evening'),
          slotDateTime: new Date(input.slotDateTime),
          budgetCap: 10,
          reason: 'Added by the test',
          status: input.ticketStatus,
        },
      });
      const { ticketId } = await prisma.meetingTicket.create({
        data: {
          groupId,
          status: input.ticketStatus,
          approvedAt: approved ? (input.approvedAt ?? new Date()) : null,
        },
      });
      if (approved) {
        await prisma.invitation.createMany({
          data: input.memberIds.map((participantId) => {
            const removed = input.removed?.includes(participantId) ?? false;
            const no = removed || (input.declined?.includes(participantId) ?? false);
            const yes = input.accepted?.includes(participantId) ?? false;
            return {
              ticketId,
              participantId,
              response: no ? ('no' as const) : yes ? ('yes' as const) : null,
              respondedAt: no || yes ? new Date() : null,
              removedAt: removed ? new Date() : null,
            };
          }),
        });
      }
      return groupId;
    },
  };
}
