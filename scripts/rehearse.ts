import { pendingProposal } from '../src/modules/demo/proposal';
import { setupMessage } from '../src/modules/demo/instinct-draft';
import { setTimeout as sleep } from 'node:timers/promises';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const env = parseEnv(readFileSync('.env.local', 'utf8'));
const target = 'postgresql://demo:local-demo@127.0.0.1:5434/dege_instinct_local';
if (
  env.DATABASE_URL !== target ||
  env.LOCAL_REHEARSAL !== 'true' ||
  env.DEMO_MODE !== 'true' ||
  env.LLM_MODE !== 'fake' ||
  env.BREVO_API_KEY ||
  env.DEMO_PERSON_EMAIL !== 'alex@example.test'
)
  throw new Error(
    'Requires the isolated local Alex rehearsal database with fake LLM and mail off.',
  );
Object.assign(process.env, env, {
  DATABASE_URL: target,
  DIRECT_URL: target,
  NODE_ENV: 'development',
});
const { prisma } = await import('../src/lib/db');
const { resetAndStart } = await import('../src/modules/demo/reset');
const { latestRun, listEvents } = await import('../src/modules/demo/store');
const sessions = await import('./instinct/session');
const local = 'http://localhost:3055';
const command = process.argv[2] ?? 'reset';
try {
  if (command === 'live') {
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: false });
    const context = await browser.newContext({ viewport: null });
    await context.addCookies([
      {
        name: 'demo_key',
        value: env.DEMO_CONTROL_KEY!,
        url: local,
        httpOnly: true,
        sameSite: 'Lax',
      },
    ]);
    const page = await context.newPage();
    await page.goto(local + '/demo/live');
    await page.waitForEvent('close', { timeout: 0 });
    await browser.close();
  } else if (command === 'brief') {
    const run = await latestRun();
    if (!run || run.step !== 'await_profile') throw Error('Use a fresh run.');
    console.log(
      setupMessage(
        readFileSync('scripts/instinct/brief.txt', 'utf8'),
        env.APP_ORIGIN!,
        run.runId,
        !!run.data.directMcp,
      ),
    );
  } else if (command === 'proposal') {
    const run = await latestRun();
    if (!process.argv[3]) throw Error('Expected the current run ID');
    const draft = pendingProposal(run, process.argv[3], run ? await listEvents(run.runId) : []);
    console.log('Subject: ' + draft.subject + '\n\n' + draft.body);
  } else if (command === 'provider-reply' || command === 'provider-sent') {
    // Record a verified Gmail message after delivery. This command never sends.
    const sent = command === 'provider-sent';
    const excerpt = process.argv.includes('--excerpt') ? readFileSync(0, 'utf8').trim() : null;
    if (excerpt && (/@|https?:|[a-z0-9]{24}/i.test(excerpt) || excerpt.length > 650))
      throw Error('Use only the short message text without headers, links, addresses or IDs');
    const [id, phase, messageId] = process.argv.slice(3);
    const run = await latestRun();
    if (
      !run?.data.providerEmail ||
      run.runId !== id ||
      !messageId ||
      !/^[a-f0-9]{12,24}$/.test(messageId) ||
      !(
        (phase === 'initial' && run.step === 'venue_reply') ||
        (phase === 'final' && run.step === 'confirmed' && run.data.finalRequested)
      )
    )
      throw Error('Expected the current pending provider request and Gmail reply ID');
    await prisma.demoEvent.create({
      data: {
        eventId: 'gmail-' + messageId,
        runId: id,
        actor: sent ? 'dege' : 'venue',
        kind: (sent ? 'provider_sent_' : 'provider_') + phase,
        title: sent
          ? 'Gmail · request sent (' + phase + ')'
          : 'Gmail · host reply received (' + phase + ')',
        body: excerpt,
      },
    });
  } else if (command === 'sync') await sessions.sync();
  else if (command === 'signal')
    await sessions.recordSignal(process.argv[3], process.argv[4], process.argv[5]);
  else if (command === 'history') sessions.history();
  else if (command === 'send' || command === 'prompt') await sessions.send(command === 'prompt');
  else if (command === 'reset') {
    const current = await latestRun();
    if (current?.data.busySince && Date.now() - current.data.busySince < 70000)
      throw new Error('Tick in progress. Retry in a moment.');
    if (
      current &&
      !['done', 'failed'].includes(current.step) &&
      !process.argv.slice(3).includes('--discard')
    )
      throw Error('Run still open. To abandon it use npm run agent:reset -- --discard');
    await sessions.archive();
    const run = await resetAndStart(
      process.argv.slice(3).some((arg) => arg === '--direct' || arg === '--auto'),
      process.argv.includes('--provider-email'),
    );
    const guide = await fetch(local + '/llms.txt').then((r) => r.text());
    if (!guide.includes('linkCode: ' + run.runId))
      throw new Error('Local reset done, but the server on 3055 did not serve this run.');
    console.log(
      'Ready. npm run agent:prompt previews the request. npm run agent:send sends it once.',
    );
  } else if (command === 'status') {
    const run = await latestRun();
    const profile = await prisma.participant.findUnique({
      where: { email: env.DEMO_PERSON_EMAIL },
      select: {
        city: true,
        interestsGoals: true,
        comfortLevel: true,
        freeSlots: true,
        budgetMax: true,
        preferredGroupSize: true,
        profileStatus: true,
      },
    });
    console.log({ run: run?.runId, step: run?.step, round: run?.data.round, profile });
  } else if (command === 'watch') {
    let last = '';
    for (;;) {
      const response = await fetch(local + '/api/demo/tick', {
        method: 'POST',
        redirect: 'error',
        headers: { origin: env.APP_ORIGIN!, cookie: 'demo_key=' + env.DEMO_CONTROL_KEY },
      });
      if (!response.ok) throw new Error('Local tick failed: ' + response.status);
      const { run, events } = await response.json();
      const state = [run?.runId, run?.step, run?.round, events.at(-1)?.eventId].join('/');
      if (state !== last) console.log(run?.step, events.at(-1)?.title);
      last = state;
      await sleep(run && !['await_profile', 'done', 'failed'].includes(run.step) ? 550 : 2000);
    }
  } else throw new Error('Use reset, status or watch');
} finally {
  await prisma.$disconnect();
}
