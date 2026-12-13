import { pendingProposal } from '../../src/modules/demo/proposal';
import { signupMessage } from '../../src/modules/demo/instinct-draft';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { prisma } from '../../src/lib/db';
import { latestRun, listEvents } from '../../src/modules/demo/store';
import { summary } from '../../src/modules/demo/metrics';
import pacing from '../../src/modules/demo/pacing.json';

const folder = '.instinct-runs';
type Chat = { Timestamp: string; FromMe: boolean; Text: string };
function messages(): Chat[] {
  return JSON.parse(execFileSync('wacli', ['instinct', 'read'], { encoding: 'utf8' }));
}
async function stamp(runId: string, kind: string, title: string, timestamp: string) {
  const eventId = runId + '-' + kind;
  await prisma.demoEvent.upsert({
    where: { eventId },
    create: {
      eventId,
      runId,
      kind,
      actor: kind === 'signal' ? 'gmail' : 'whatsapp',
      title,
      at: new Date(timestamp),
    },
    update: {},
  });
}
export async function sync() {
  const run = await latestRun();
  if (!run) throw Error('No current run');
  const chat = messages().sort((a, b) => a.Timestamp.localeCompare(b.Timestamp));
  const sentEvent = (await listEvents(run.runId)).find((e) => e.kind === 'whatsapp');
  const attempt = folder + '/' + run.runId + '.attempt';
  const prompt = existsSync(attempt) ? readFileSync(attempt, 'utf8') : null;
  const idx = chat.findIndex(
    (m) =>
      m.FromMe &&
      (sentEvent
        ? Date.parse(m.Timestamp) === Date.parse(sentEvent.at)
        : prompt
          ? m.Text === prompt && m.Text.includes('?run=' + run.runId)
          : m.Text.endsWith('?run=' + run.runId)),
  );
  if (idx === -1) throw Error('No outgoing Instinct message for this run.');
  const sent = chat[idx]!;
  await stamp(run.runId, 'whatsapp', 'WhatsApp → Instinct · request sent', sent.Timestamp);
  const next = chat[idx + 1];
  if (next && !next.FromMe)
    await stamp(run.runId, 'reply', 'Instinct → WhatsApp · reply received', next.Timestamp);
  const confirmed = (await listEvents(run.runId)).find((e) => e.kind === 'confirmed');
  if (confirmed) {
    for (const msg of chat.slice(idx + 1)) {
      if (msg.FromMe) break;
      if (Date.parse(msg.Timestamp) >= Date.parse(confirmed.at)) {
        await stamp(
          run.runId,
          'after_confirmation',
          'Instinct → WhatsApp · message after confirmation',
          msg.Timestamp,
        );
        break;
      }
    }
  }
  await archive(sent.Text);
}
export async function recordSignal(
  id: string | undefined,
  at: string | undefined,
  receivedSubject?: string,
) {
  const run = await latestRun();
  if (!run || run.runId !== id || !at || !Number.isFinite(Date.parse(at)))
    throw Error('Expected current run ID and Gmail delivery ISO timestamp');
  const events = await listEvents(id);
  if (run.data.consentV1 || !run.data.personEmail) {
    const { issued, subject } = pendingProposal(run, id, events);
    if (
      Date.parse(at) < issued ||
      Date.parse(at) > Date.now() ||
      receivedSubject !== subject ||
      !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(at)
    )
      throw Error('Expected verified inbox delivery time after invitation and exact subject');
    await stamp(id, 'signal', 'Gmail · proposal delivery verified', at);
    await archive();
    return;
  }
  const sent = events.find((e) => e.kind === 'whatsapp');
  if (!sent || Date.parse(at) < Date.parse(sent.at) || Date.parse(at) > Date.now())
    throw Error('Delivery outside run');
  await stamp(id, 'signal', 'Gmail · invitation signal delivered', at);
  await archive();
}
export async function archive(prompt?: string) {
  const run = await latestRun();
  if (!run) return;
  const events = await listEvents(run.runId);
  if (!events.some((e) => ['whatsapp', 'mcp'].includes(e.kind))) return;
  mkdirSync(folder, { mode: 0o700, recursive: true });
  const path = folder + '/' + run.runId + '.json';
  const prev = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const data = {
    run: run.runId,
    step: run.step,
    office: run.data.office,
    prompt: prompt ?? prev.prompt,
    pacing: prev.pacing ?? pacing,
    ...summary(events),
    events: events.map(({ at, actor, kind }) => ({ at, actor, kind })),
  };
  writeFileSync(path, JSON.stringify(data, null, 2), { mode: 0o600 });
  console.log(data.run, data.step, summary(events));
}
export function history() {
  if (!existsSync(folder)) return console.log('No runs saved yet.');
  console.table(
    readdirSync(folder)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => {
        const {
          run,
          step,
          clock,
          guide,
          mcp,
          profile,
          trigger,
          group,
          invite,
          confirmation,
          reply,
          afterConfirmation,
          confirmationToWhatsApp,
          signalToRead,
        } = JSON.parse(readFileSync(folder + '/' + f, 'utf8'));
        return {
          run: run.slice(-6),
          step,
          clock,
          guide,
          mcp,
          profile,
          trigger,
          group,
          invite,
          confirmation,
          reply,
          afterConfirmation:
            afterConfirmation ?? (confirmation != null && reply >= confirmation ? reply : null),
          confirmationToWhatsApp: confirmationToWhatsApp ?? null,
          signalToRead: signalToRead ?? null,
        };
      }),
  );
}
export async function send(preview: boolean) {
  const run = await latestRun();
  if (!run || (!preview && run.step !== 'await_profile')) throw Error('Requires a fresh run.');
  const url = process.env.APP_ORIGIN + '/llms.txt?run=' + run.runId;
  const variant = process.argv[3] ?? (run.data.directMcp ? 'direct' : 'email');
  if (variant !== (run.data.directMcp ? 'direct' : 'email'))
    throw Error('Use the notification path selected at reset.');
  const prompt = signupMessage(process.env.APP_ORIGIN!, run.runId, !!run.data.directMcp);
  console.log(prompt);
  if (preview) {
    if (run.step !== 'await_profile')
      console.log('Preview only. Reset for a fresh link before sending.');
    return;
  }
  const guide = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
    headers: { 'user-agent': 'DEGE-Preflight' },
  });
  if (!guide.ok || !(await guide.text()).includes('linkCode: ' + run.runId))
    throw Error('Public guide check failed. Nothing sent.');
  if (
    (await listEvents(run.runId)).some((e) => e.kind === 'whatsapp') ||
    messages().some((m) => m.FromMe && m.Text.endsWith('?run=' + run.runId))
  )
    throw Error('Already sent.');
  mkdirSync(folder, { mode: 0o700, recursive: true });
  writeFileSync(folder + '/' + run.runId + '.attempt', prompt, { flag: 'wx', mode: 0o600 });
  const child = spawn('wacli', ['instinct', 'ask', prompt], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const completion = new Promise<number | null>((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  for await (const line of createInterface({ input: child.stdout })) {
    console.log(line);
    if (!line.startsWith('{')) continue;
    const msg: Chat = JSON.parse(line);
    if (msg.FromMe && msg.Text === prompt)
      await stamp(run.runId, 'whatsapp', 'WhatsApp → Instinct · request sent', msg.Timestamp);
  }
  const status = await completion;
  await sync();
  if (status !== 0) throw Error('Check wacli instinct read or wait. Do not retry the send.');
}
