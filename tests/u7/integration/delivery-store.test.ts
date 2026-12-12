import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db';
import { NotificationsService } from '@/modules/notifications/service';
import { PrismaDeliveryStore } from '@/modules/notifications/prisma-store';
import { deliveryStoreBehaviour } from '../suites/delivery-store-suite';

let n = 0;

/** One approved meeting with one invitation; returns the invitation id. */
async function addInvitation(): Promise<string> {
  n += 1;
  const person = await prisma.participant.create({
    data: { name: 'Rafael', email: `u7-${n}@example.test`, city: 'Madrid' },
  });
  const group = await prisma.matchGroup.create({
    data: {
      city: 'Madrid',
      memberIds: [person.participantId],
      sharedSlot: 'weekday_evening',
      slotDateTime: new Date('2026-12-18T18:30:00Z'),
      budgetCap: 10,
      reason: 'Evenings',
    },
  });
  const ticket = await prisma.meetingTicket.create({
    data: { groupId: group.groupId, status: 'approved' },
  });
  const invitation = await prisma.invitation.create({
    data: { ticketId: ticket.ticketId, participantId: person.participantId },
  });
  return invitation.invitationId;
}

describe('DeliveryStore on real Postgres (migration 20261212190000_u7_delivery_record)', () => {
  deliveryStoreBehaviour(() => ({ store: new PrismaDeliveryStore(prisma), addInvitation }));

  it('two concurrent deliveries of one invitation leave a single row', async () => {
    const id = await addInvitation();
    const store = new PrismaDeliveryStore(prisma);
    const service = new NotificationsService({
      store,
      identity: {
        getParticipant: async () =>
          ({ participantId: 'p', name: 'Rafael', email: 'r@example.test' }) as never,
      },
      email: { send: async () => ({ messageId: '<m@brevo>' }) },
      agent: { queue: async () => 'queued' },
      appOrigin: null,
    });
    const input = {
      invitationId: id,
      participantId: 'p',
      channel: 'email' as const,
      content: {
        dateTime: '2026-12-18T18:30:00.000Z',
        venueName: 'V',
        address: 'A',
        hostName: 'H',
      },
    };
    const results = await Promise.all([
      service.deliverInvitation(input),
      service.deliverInvitation(input),
    ]);
    expect(results.every((r) => r.status === 'sent')).toBe(true);
    expect(await prisma.deliveryRecord.count({ where: { invitationId: id } })).toBe(1);
  });
});
