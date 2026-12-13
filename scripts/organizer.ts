import { readFileSync } from 'node:fs';
import { setupMessage, signupMessage } from '../src/modules/demo/instinct-draft';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { rehearsal } from '../src/modules/demo/config';

const url = new URL(process.env.DATABASE_URL!);
if (
  !rehearsal() ||
  url.hostname !== '127.0.0.1' ||
  url.pathname !== '/dege_organizer' ||
  url.search ||
  Number(url.port) <= 5434 ||
  process.env.APP_ORIGIN !== 'http://localhost:3167' ||
  process.env.DIRECT_URL !== url.href ||
  process.env.BREVO_API_KEY ||
  process.env.DEMO_PERSON_EMAIL !== 'alex@example.test'
) {
  throw Error('Requires dedicated local dege_organizer database and Alex rehearsal settings');
}
const { prisma } = await import('../src/lib/db');
const { latestRun } = await import('../src/modules/demo/store');
const [command, runId, flag] = process.argv.slice(2);
try {
  const current = await latestRun();
  if (command === 'init' && (!runId || runId === '--signal') && !flag) {
    if (current || (await prisma.participant.count()) || (await prisma.meetingTicket.count()))
      throw Error('Use an empty rehearsal database');
    const { resetAndStart } = await import('../src/modules/demo/reset');
    const run = await resetAndStart(runId !== '--signal', true, true);
    console.log('Organizer ready. Run ID:', run.runId);
  } else if (command === 'brief' || command === 'prompt') {
    if (
      !current?.data.organizer ||
      current.runId !== runId ||
      current.step !== 'await_profile' ||
      flag
    )
      throw Error('Expected a fresh organizer run and matching run ID');
    const origin = new URL(process.env.PUBLIC_ORIGIN!);
    if (origin.protocol !== 'https:' || origin.origin !== process.env.PUBLIC_ORIGIN)
      throw Error('Expected the authorized HTTPS origin without a path');
    const direct = !!current.data.directMcp;
    console.log(
      command === 'prompt'
        ? signupMessage(origin.origin, current.runId)
        : setupMessage(
            readFileSync('scripts/instinct/brief.txt', 'utf8'),
            origin.origin,
            current.runId,
            direct,
            direct ? undefined : z.email().parse(process.env.ORGANIZER_SELF),
          ),
    );
  } else if (
    command === 'watch' &&
    current?.data.organizer &&
    current.runId === runId &&
    flag === '--send-test-mail'
  ) {
    const env = z
      .object({
        ORGANIZER_ANTHROPIC_KEY: z.string().min(1),
        ORGANIZER_GMAIL_TOKEN: z.string().min(1),
        ORGANIZER_HOST: z.email(),
        ORGANIZER_SELF: z.email(),
      })
      .parse(process.env);
    const { claudeAgent } = await import('../src/modules/organizer/agent');
    const { gmail } = await import('../src/modules/organizer/mail');
    const { fictionalInbox } = await import('../src/modules/organizer/guests');
    const { advance } = await import('../src/modules/demo/driver');
    const ports = {
      agent: claudeAgent(env.ORGANIZER_ANTHROPIC_KEY),
      mail: gmail(env.ORGANIZER_GMAIL_TOKEN, env.ORGANIZER_HOST, env.ORGANIZER_SELF),
      inbox: fictionalInbox,
    };
    const deadline = Date.now() + 35 * 60_000;
    while (true) {
      if (Date.now() >= deadline) throw Error('Watcher timed out. Check this run before resuming.');
      const run = await advance(ports, runId);
      if (!run || run.runId !== runId) throw Error('Run changed');
      if (run.data.organizer?.hold || run.step === 'failed')
        throw Error(run.data.organizer?.hold ?? 'Meeting failed');
      if (run.step === 'done') {
        console.log('Run ended');
        break;
      }
      await sleep(900);
    }
  } else
    throw Error('Expected init [--signal] or brief/prompt RUN_ID or watch RUN_ID --send-test-mail');
} finally {
  await prisma.$disconnect();
}
