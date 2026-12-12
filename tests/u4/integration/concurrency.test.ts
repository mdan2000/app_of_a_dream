import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db';
import { PrismaMeetingsStore } from '@/modules/meetings/prisma-store';

/**
 * Regression for review 2913046 finding 1: concurrent `group.formed` deliveries created several
 * tickets (and so several invitations per person). The race is at ticket creation, not approval.
 * Repeated because the number of duplicates the old code produced varied from run to run.
 */
describe('MeetingsStore concurrency on real Postgres', () => {
  for (let round = 1; round <= 5; round += 1) {
    it(`creates one ticket and one invitation per member under concurrent delivery (#${round})`, async () => {
      const store = new PrismaMeetingsStore(prisma);
      const people = await Promise.all(
        [1, 2, 3].map((n) =>
          prisma.participant.create({
            data: { name: 'Demo', email: `u4-${round}-${n}@example.test`, city: 'Madrid' },
          }),
        ),
      );
      const memberIds = people.map((person) => person.participantId);
      const group = await prisma.matchGroup.create({
        data: {
          city: 'Madrid',
          memberIds,
          sharedSlot: 'weekday_evening',
          slotDateTime: new Date('2027-01-14T18:00:00Z'),
          budgetCap: 10,
          reason: 'Demo',
        },
      });
      const venue = await prisma.venue.create({
        data: {
          city: 'Madrid',
          name: 'Demo',
          address: 'Demo',
          hostName: 'Demo',
          pricePerPerson: 0,
        },
      });
      await Promise.all(Array.from({ length: 6 }, () => store.createTicketIfAbsent(group.groupId)));
      const tickets = (await store.listTickets('pending')).filter(
        (t) => t.groupId === group.groupId,
      );
      expect(tickets).toHaveLength(1);
      const ticketId = tickets[0]!.ticketId;
      const results = await Promise.all(
        [1, 2].map(() => store.approveTicket(ticketId, venue.venueId, memberIds)),
      );
      expect(results.filter(Boolean)).toHaveLength(1);
      const invites = await store.invitationsForTicket(ticketId);
      expect(invites.map((i) => i.participantId).sort()).toEqual([...memberIds].sort());
      expect(await prisma.invitation.count()).toBe(3);
    });
  }

  it('the database itself rejects a second ticket for the same group', async () => {
    const group = await prisma.matchGroup.create({
      data: {
        city: 'Madrid',
        memberIds: [],
        sharedSlot: 'weekday_evening',
        slotDateTime: new Date('2027-01-14T18:00:00Z'),
        budgetCap: 10,
        reason: 'Demo',
      },
    });
    await prisma.meetingTicket.create({ data: { groupId: group.groupId } });
    await expect(
      prisma.meetingTicket.create({ data: { groupId: group.groupId } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});
