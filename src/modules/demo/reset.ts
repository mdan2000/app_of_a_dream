/**
 * Demo reset: clears every person, group, meeting and run except the real person, whose profile
 * is emptied so their agent can fill it again from one prompt. Approvers and Claude spend stay.
 * Only callable when DEMO_MODE=true (the demo database).
 */
import venuesFile from '../../../data/venues.json';
import { prisma, withDb } from '@/lib/db';
import { PrismaVenueCatalogue } from '@/modules/demo-data/venue-catalogue';
import { importVenues } from '@/modules/demo-data/venue-file';
import { demoPerson } from './config';
import { addEvent, createRun, type Run } from './store';

export async function resetAndStart(): Promise<Run> {
  const person = demoPerson();
  if (!person) throw new Error('DEMO_PERSON_EMAIL is not set');
  await withDb(() =>
    prisma.$transaction([
      prisma.demoRun.deleteMany(),
      prisma.deliveryRecord.deleteMany(),
      prisma.agentOutbox.deleteMany(),
      prisma.invitation.deleteMany(),
      prisma.meetingTicket.deleteMany(),
      prisma.matchGroup.deleteMany(),
      prisma.matchingRound.deleteMany(),
      prisma.poolEntry.deleteMany(),
      prisma.chatConversation.deleteMany(),
      prisma.agentLink.deleteMany(),
      prisma.participant.deleteMany({ where: { email: { not: person.email } } }),
    ]),
  );
  const emptyProfile = {
    city: null,
    interestsGoals: null,
    helpWith: null,
    comfortLevel: null,
    preferredGroupSize: null,
    freeSlots: [],
    budgetMax: null,
    profileStatus: 'incomplete' as const,
    invitationChannel: 'email' as const,
    pausedAt: null,
  };
  await withDb(() =>
    prisma.participant.upsert({
      where: { email: person.email },
      update: emptyProfile,
      create: { name: person.name, email: person.email, ...emptyProfile },
    }),
  );
  await importVenues(new PrismaVenueCatalogue(prisma), venuesFile, { confirm: true });
  const run = await createRun('await_profile', { round: 0, roles: {}, answers: {} });
  await addEvent(run.runId, {
    actor: 'system',
    kind: 'start',
    title: `Demo ready. Waiting for ${person.name}'s agent: one prompt, "I want to go to a meeting from D.E.G.eneration".`,
  });
  return run;
}
