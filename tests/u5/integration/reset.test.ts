import { expect, it } from 'vitest';
import rows from '../../../kit_hackathon_networking/json/respuestas.json';
import { FakeLlm } from '@/lib/llm/fake';
import type { GroupingRequestData } from '@/modules/matching/claude-grouper';
import { prisma } from '@/lib/db';
import { buildServices, prismaStores } from '@/stubs/register';
import { buildDataset } from '@/modules/demo-data/dataset';
import { resetDemo } from '@/modules/demo-data/reset';

it('loads a quiet pool, supports real U3 matching and resets between scenarios atomically', async () => {
  const llm = new FakeLlm();
  const app = buildServices({ ...prismaStores(), llm });
  const recorded = buildDataset('recorded', rows);
  await resetDemo(prisma, recorded);
  expect(await app.matching.ungrouped('Madrid')).toHaveLength(54);
  expect(await prisma.matchingRound.count()).toBe(0);
  await app.matching.runRound('Madrid', 'manual');
  // U3 can split one city across several parallel grouping requests.
  const candidates = llm.calls.flatMap((call) => {
    const request: GroupingRequestData = JSON.parse(call.messages[0]!.content);
    return request.candidates;
  });
  const lawyer = candidates.find((c) =>
    c.interestsGoals?.includes('Pasar a in-house con más de 40 años'),
  );
  expect(lawyer?.interestsGoals).toContain('con discreción');
  expect(lawyer?.helpWith).toContain('abogado extranjero');
  expect(
    candidates.some(
      (c) =>
        c.interestsGoals?.includes('compliance tecnológico') &&
        c.helpWith?.includes('Pasar de abogada de despacho a compliance in-house'),
    ),
  ).toBe(true);
  expect(await prisma.meetingTicket.count()).toBeGreaterThan(0);
  const live = buildDataset('live', rows);
  await expect(
    resetDemo(prisma, { ...live, people: [...live.people, live.people[0]!] }),
  ).rejects.toThrow();
  expect(await prisma.participant.count()).toBe(120);
  expect(await resetDemo(prisma, live)).toEqual({
    participants: 114,
    venues: 16,
    rounds: 0,
    invitations: 0,
  });
  expect(await prisma.meetingTicket.count()).toBe(0);
  expect(await app.matching.ungrouped('Madrid')).toHaveLength(48);
  expect(await prisma.approverAccount.count()).toBe(1);
});

it('starts the Madrid round on Alex’s profile completion and creates an approvable group', async () => {
  const app = buildServices(prismaStores());
  await resetDemo(prisma, buildDataset('recorded', rows));
  const { participantId } = await app.identity.signInParticipant({
    name: 'Alex',
    email: 'alex@example.com',
  });
  await app.identity.updateProfile({
    participantId,
    source: 'chat',
    patch: {
      city: 'Madrid',
      interestsGoals: 'Fundador SaaS B2B, busco inversores para mi primera ronda',
      helpWith: 'Producto e IA',
      comfortLevel: 2,
      preferredGroupSize: 'small',
      freeSlots: ['weekday-evening'],
      budgetMax: 30,
    },
  });
  const group = await prisma.matchGroup.findFirstOrThrow({
    where: { memberIds: { has: participantId } },
    include: { ticket: true },
  });
  expect(group.sharedSlot).toBe('weekday_evening');
  expect(group.ticket).not.toBeNull();
  expect(
    await prisma.venue.count({
      where: { city: 'Madrid', pricePerPerson: { lte: group.budgetCap } },
    }),
  ).toBeGreaterThan(0);
});
