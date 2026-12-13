import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db';

/**
 * The whole demo story on real Postgres with LLM_MODE=fake (scripted agents, rule grouping):
 * reset, the person's agent fills the profile, grouping, automatic booking, emails, the agents'
 * answers (the person's through the signed link), the cascade of cancellations and the meeting.
 */
const ENV = {
  DEMO_MODE: 'true',
  DEMO_PERSON_EMAIL: 'danil@example.test',
  DEMO_PERSON_NAME: 'Danil',
  DEMO_PERSON_WAIT_SECONDS: '600',
};

describe('demo story on real Postgres', () => {
  beforeAll(() => Object.assign(process.env, ENV));
  afterAll(() => {
    for (const key of Object.keys(ENV)) delete process.env[key];
  });

  it('plays from one prompt to a held meeting, with two agents leaving in turn', async () => {
    const { resetAndStart } = await import('@/modules/demo/reset');
    const { tick } = await import('@/modules/demo/driver');
    const { listEvents, latestRun } = await import('@/modules/demo/store');
    const { GET: answerLink } = await import('@/app/a/[token]/route');
    const { demoAnswer, demoUpdates } = await import('@/modules/demo/agent-status');

    const run = await resetAndStart();
    expect(run.step).toBe('await_profile');
    expect(await prisma.venue.count({ where: { city: 'Madrid' } })).toBeGreaterThan(0);

    // Nothing happens until the person's agent has filled the profile; get_updates says to join.
    expect((await tick())?.step).toBe('await_profile');
    expect((await demoUpdates(ENV.DEMO_PERSON_EMAIL)).status).toBe('not_joined');
    expect((await demoAnswer(ENV.DEMO_PERSON_EMAIL, 'yes')).message).toMatch(/nothing to answer/);
    await prisma.participant.update({
      where: { email: ENV.DEMO_PERSON_EMAIL },
      data: {
        city: 'Madrid',
        interestsGoals: 'AI agents and startups',
        helpWith: 'TypeScript',
        comfortLevel: 4,
        preferredGroupSize: 'medium',
        freeSlots: ['weekday_evening'],
        budgetMax: 20,
        profileStatus: 'complete',
      },
    });

    const followed = new Set<string>();
    let answeredInApp = false;
    const { services } = await import('@/stubs/register');
    let step = 'await_profile';
    for (let i = 0; i < 80 && !['done', 'failed'].includes(step); i += 1) {
      // Skip the reading pauses.
      await prisma.$executeRaw`UPDATE demo_run SET data = data - 'nextAt'`;
      step = (await tick())!.step;
      // The first email is answered over MCP (get_updates, answer_meeting); later ones by link.
      const update = await demoUpdates(ENV.DEMO_PERSON_EMAIL);
      if (update.status === 'invited' && followed.size === 0) {
        expect(update.email).toContain('Who is coming:');
        expect((await demoAnswer(ENV.DEMO_PERSON_EMAIL, 'yes')).status).toBe('answered');
        expect((await demoAnswer(ENV.DEMO_PERSON_EMAIL, 'yes')).message).toMatch(
          /already answered/,
        );
        expect((await demoUpdates(ENV.DEMO_PERSON_EMAIL)).status).toBe('answered');
      }
      // A later email is answered on the site, the way a browsing agent does it.
      const now = await latestRun();
      if (
        update.status === 'invited' &&
        followed.size > 0 &&
        now!.data.round === 1 &&
        !answeredInApp
      ) {
        answeredInApp = true;
        // DEGE's update reopened the invitation on the site: the earlier "yes" no longer stands.
        const reopened = await prisma.invitation.findUniqueOrThrow({
          where: { invitationId: now!.data.personEmail!.invitationId },
        });
        expect(reopened.response).toBeNull();
        await services().tickets.respond(
          now!.data.personEmail!.invitationId,
          now!.data.personId!,
          'yes',
        );
        followed.add('in-app');
        continue;
      }
      // The person's agent reads DEGE's email and follows the "yes" link once per email.
      for (const event of await listEvents(run.runId)) {
        const yes = event.body?.match(/Yes, I'll be there: \S+\/a\/(\S+)/);
        if (yes && !followed.has(yes[1]!)) {
          followed.add(yes[1]!);
          const response = await answerLink(new Request(`http://localhost/a/${yes[1]}`), {
            params: Promise.resolve({ token: yes[1]! }),
          });
          expect([200]).toContain(response.status);
        }
      }
    }

    const events = await listEvents(run.runId);
    const titles = events.map((e) => e.title);
    expect(step).toBe('done');
    expect((await demoUpdates(ENV.DEMO_PERSON_EMAIL)).status).toBe('done');
    expect(titles.some((t) => t.startsWith('Group formed:') && t.includes('Danil'))).toBe(true);
    expect(titles.some((t) => t.includes('No approver needed'))).toBe(true);
    const noes = events.filter((e) => e.kind === 'no');
    expect(noes.length).toBeGreaterThanOrEqual(1);
    // One agent leaves per email round: never two "can't go" before DEGE's update email.
    const updates = events.filter((e) => e.kind === 'update');
    expect(updates).toHaveLength(noes.length);
    expect(titles.filter((t) => t.includes("Danil's agent → DEGE: I'm in"))).toHaveLength(
      noes.length + 1,
    );
    expect(titles.some((t) => t.startsWith('Everyone left is in'))).toBe(true);
    expect(events.at(-1)!.kind).toBe('meeting');

    const ticket = await prisma.meetingTicket.findUniqueOrThrow({
      where: { ticketId: (await latestRun())!.data.ticketId! },
      include: { invitations: true },
    });
    expect(ticket.status).toBe('approved');
    const going = ticket.invitations.filter((i) => i.response === 'yes');
    expect(going.length).toBe(ticket.invitations.length - noes.length);
    expect(going.length).toBeGreaterThanOrEqual(3);

    // An answer link is single-use per round and a forged one is refused.
    const [token] = [...followed].filter((t) => t !== 'in-app');
    const again = await answerLink(new Request('http://localhost/a/x'), {
      params: Promise.resolve({ token: token! }),
    });
    expect(await again.text()).toContain('Already answered');
    const forged = await answerLink(new Request('http://localhost/a/x'), {
      params: Promise.resolve({ token: `${token!.split('.')[0]}.bad` }),
    });
    expect(forged.status).toBe(400);
  }, 120_000);
});
