/**
 * Demo reset: clears every person, group, meeting and run. The configured demo person (if any) is
 * kept with an empty profile; anyone else can join too, with their own email, and the next run
 * follows whoever's agent joins first. Approvers and Claude spend stay.
 * Only callable when DEMO_MODE=true (the demo database).
 */
import venuesFile from '../../../data/venues.json';
import { prisma, withDb } from '@/lib/db';
import { PrismaVenueCatalogue } from '@/modules/demo-data/venue-catalogue';
import { importVenues } from '@/modules/demo-data/venue-file';
import { shakers } from './shakers';
import { rehearsal, demoPerson } from './config';
import { addEvent, createRun, type Run } from './store';

export async function resetAndStart(
  directMcp = false,
  providerEmail = false,
  organizer = false,
): Promise<Run> {
  const person = demoPerson();
  if (rehearsal() && !person) throw new Error('DEMO_PERSON_EMAIL is not set');
  if (organizer && (!rehearsal() || !providerEmail)) throw Error('Expected organizer rehearsal');
  if (!organizer)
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
        prisma.participant.deleteMany({ where: person ? { email: { not: person.email } } : {} }),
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
  if (person) {
    await withDb(() =>
      prisma.participant.upsert({
        where: { email: person.email },
        update: emptyProfile,
        create: { name: person.name, email: person.email, ...emptyProfile },
      }),
    );
  }
  const office = rehearsal();
  await importVenues(
    new PrismaVenueCatalogue(prisma),
    office ? [...venuesFile, shakers] : venuesFile,
    { confirm: true },
  );
  const run = await createRun('await_profile', {
    ...(organizer ? { organizer: {} } : {}),
    ...(office ? { office: true } : {}),
    round: 0,
    roles: {},
    answers: {},
    ...(providerEmail ? { providerEmail: true } : {}),
    ...(directMcp ? { directMcp: true } : {}),
  });
  await addEvent(run.runId, {
    actor: 'system',
    kind: 'start',
    title: `Demo ready. Waiting for a personal agent (anyone's, with their own email): one prompt, "I want to go to a meeting from D.E.G.eneration".`,
  });
  return run;
}
