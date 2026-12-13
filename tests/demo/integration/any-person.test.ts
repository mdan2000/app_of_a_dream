import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db';

/** Anyone can try the demo: the run follows whoever's agent joins first, with their own email. */
describe('demo run for any person', () => {
  beforeAll(() => {
    process.env.DEMO_MODE = 'true';
    delete process.env.DEMO_PERSON_EMAIL;
  });
  afterAll(() => {
    delete process.env.DEMO_MODE;
  });

  it('follows the first agent to join and ignores a later one', async () => {
    const { resetAndStart } = await import('@/modules/demo/reset');
    const { tick } = await import('@/modules/demo/driver');
    const { demoLinkCode } = await import('@/modules/demo/join');
    const { latestRun } = await import('@/modules/demo/store');

    await resetAndStart();
    await demoLinkCode('Ana@Example.test', 'MCP introduce_person', 'Ana');
    await demoLinkCode('late@example.test', 'MCP introduce_person', 'Late');
    expect((await latestRun())!.data.joinerEmail).toBe('ana@example.test');

    // Late fills a profile first, but the run is Ana's: it waits for her.
    const profile = {
      city: 'Madrid' as const,
      interestsGoals: 'Climbing and AI',
      helpWith: 'Design',
      comfortLevel: 4,
      preferredGroupSize: 'medium' as const,
      freeSlots: ['weekday_evening' as const],
      budgetMax: 20,
      profileStatus: 'complete' as const,
    };
    await prisma.participant.update({ where: { email: 'late@example.test' }, data: profile });
    expect((await tick())?.step).toBe('await_profile');

    const ana = await prisma.participant.update({
      where: { email: 'ana@example.test' },
      data: profile,
    });
    await prisma.$executeRaw`UPDATE demo_run SET data = data - 'nextAt'`;
    const run = await tick();
    expect(run?.step).toBe('matching');
    expect(run?.data.personId).toBe(ana.participantId);
  });
});
