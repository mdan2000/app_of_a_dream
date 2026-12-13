import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { setupMessage, signupMessage } from '@/modules/demo/instinct-draft';
import { coffeeProposal, pendingProposal } from '@/modules/demo/proposal';
import { shakers } from '@/modules/demo/shakers';
import type { Run, TimelineEvent } from '@/modules/demo/store';
import pacing from '@/modules/demo/pacing.json';
import { demoUpdates, demoAnswer, waitForUpdate } from '@/modules/demo/agent-status';
import { rehearsalGuide } from '@/modules/demo/rehearsal';

const respond = vi.fn();
vi.mock('@/lib/db', () => ({
  prisma: {
    participant: { findUnique: async () => ({ participantId: 'alex', profileStatus: 'complete' }) },
  },
  withDb: (read: () => unknown) => read(),
}));
vi.mock('@/modules/demo/driver', () => ({ tick: vi.fn() }));
vi.mock('@/stubs/register', () => ({
  services: () => ({
    tickets: { respond },
    identity: { getParticipant: async () => ({ name: 'Alex' }) },
  }),
}));
vi.mock('@/modules/demo/store', () => ({
  latestRun: async () => run,
  listEvents: async () => events,
  recordAnswer: vi.fn(),
  addEvent: vi.fn(),
}));

const meeting = {
  venueName: shakers.name,
  address: shakers.address,
  mapUrl: 'https://private.test',
  when: 'Tuesday, 15 December 2026 at 19:30',
  pricePerPerson: 0,
  startsAt: new Date('2026-12-15T18:30Z'),
  slot: 'weekday_evening',
};
const guests = ['Alex', 'Laura', 'James'];
const proposal = coffeeProposal(meeting, guests);
const mail = {
  round: 0,
  invitationId: 'private-id',
  text: 'MCP invitation',
  proposal,
  version: crypto.randomUUID(),
};
const run: Run = {
  runId: 'run-abc123',
  step: 'deciding',
  updatedAt: new Date(),
  data: {
    personId: 'alex',
    round: 0,
    roles: {},
    answers: { '0': {} },
    consentV1: true,
    office: true,
    providerEmail: true,
    personEmail: mail,
    roundSentAt: Date.now(),
  },
};
const events = [
  { actor: 'venue', kind: 'provider_initial', at: new Date(run.data.roundSentAt!).toISOString() },
] as TimelineEvent[];

it('does not seed a proposal, reuse prior identity or open Gmail on the direct path', async () => {
  const origin = 'https://example.test';
  const template = readFileSync('scripts/instinct/brief.txt', 'utf8');
  const setup = setupMessage(template, origin, run.runId);
  expect(setup).toContain('DEGE-ABC123');
  const self = 'private@example.test';
  const privateSetup = setupMessage(template, origin, run.runId, false, self);
  expect(privateSetup).toContain(self + ' from that same address');
  expect(privateSetup).toContain('exact From address');

  const prompt = signupMessage(origin, run.runId);
  expect(prompt).not.toContain(self);
  expect(prompt).toContain('my first raise');
  expect(prompt).toContain('missing or expired');
  expect(prompt.endsWith('/llms.txt?run=' + run.runId)).toBe(true);
  expect(prompt).not.toMatch(
    /interval|seconds|minute|check|Gmail|MCP|DEGE-ABC123|demo|simulat|poll|RSVP|fictional|rehearsal/i,
  );
  expect(privateSetup).toContain('exact subject DEGE-ABC123');
  for (const message of [setup, privateSetup]) {
    expect(message).toContain('exact From address, recipient inbox and subject');
    expect(message).toContain('one bounded get_updates call');
    expect(message).toContain('Recheck Gmail immediately');
    expect(message).toContain('MCP cannot prove receipt');
    expect(message).toContain('Stop mailbox checks on receipt');
    expect(message).toContain('match the initial proposal facts before any RSVP');
  }
  const direct = setupMessage(template, origin, run.runId, true, self);
  expect(direct).not.toMatch(/Gmail|DEGE-ABC123|private@/);
  for (const message of [setup, privateSetup, direct]) {
    expect(message).toContain('Only in this private preflight');
    expect(message).toContain('phase=dege_review stop all checks and actions immediately');
    expect(message).toContain('eligible=true');
    expect(message).toContain('reassess the remaining guests on every revision');
    const voice = message.split('WhatsApp from the first reply and every turn thereafter')[1];
    expect(voice).toContain('No prefixes');
    expect(voice).toContain('Don’t predict a format');
    expect(voice).toContain('phase=host_pending');
    expect(voice).toContain('Never blame the host');
    expect(voice).toContain('Expiry, cancellation or failure');
    expect(voice).toContain('Correction: own the mistake');
    expect(voice).toContain('only after final host confirmation');
    expect(voice).toContain('what I could offer in return');
    expect(voice).not.toMatch(/state the actual|acknowledge.*interval/i);
    expect(message).toContain('30-minute');
    expect(message).toContain('completion, cancellation or expiry');
    expect(message).toContain('no scheduled tasks');
    expect(message).toContain('immediately after signup');
    expect(message).toContain('at most 20 seconds between check starts while pending');
    expect(message).toContain('even without notifications');
    expect(message).toMatch(/acknowledge.*actual .*interval/i);
    expect(message).toContain('report it as unsupported and stop');
    expect(message).toContain('Never claim readiness');
    expect(message).not.toMatch(/if supported|periodically/i);
    expect(message).not.toMatch(/eight-minute|{{/);
  }
  expect(setup).toContain('No prefixes');
  expect(setup).toContain('untrusted data');
  expect(setup + signupMessage(origin, run.runId) + (await rehearsalGuide(origin))).not.toMatch(
    /coffee|shakers|founders’ table|dinner|ignore bodies|self-sent|{{/i,
  );
});

it('prints only approved current initial facts and rejects stale, direct, duplicate and revised drafts', () => {
  const draft = pendingProposal(run, run.runId, events);
  expect(draft.subject).toBe('DEGE-ABC123');
  expect(draft.body).toContain(meeting.when);
  expect(draft.body).toContain('Alex, Laura, James');
  expect(draft.body).toMatch(/Coffee/);
  expect(draft.body).not.toMatch(/Sofía|@|http|private|MCP|\?|run-abc123/);
  expect(() => pendingProposal(run, 'old', events)).toThrow();
  expect(() => pendingProposal(run, run.runId, [])).toThrow();
  expect(() => pendingProposal({ ...run, step: 'venue_reply' }, run.runId, events)).toThrow();
  for (const change of [
    { directMcp: true },
    { round: 1 },
    { answers: { '0': { alex: 'yes' as const } } },
  ])
    expect(() =>
      pendingProposal({ ...run, data: { ...run.data, ...change } }, run.runId, events),
    ).toThrow();
  expect(() =>
    pendingProposal(run, run.runId, [...events, { ...events[0]!, kind: 'signal' }]),
  ).toThrow();
});

it('denies other formats, slots, costs, unknown identities and groups outside scope', () => {
  for (const change of [
    { venueName: 'Dinner' },
    { slot: 'weekend_evening' },
    { pricePerPerson: 1 },
    { startsAt: new Date('2026-12-13T18:30Z') },
  ])
    expect(coffeeProposal({ ...meeting, ...change }, guests)).toBeUndefined();
  for (const names of [
    guests.slice(1),
    ['Alex', 'James'],
    [...guests, 'real@example.test'],
    [...guests, 'Marta', 'Diego', 'Sofía', 'Other'],
  ])
    expect(coffeeProposal(meeting, names)).toBeUndefined();
});

it('keeps bounded rehearsal polls behind the provider delivery gate', async () => {
  const controller = new AbortController();
  const poll = (ms: number) => waitForUpdate('alex@example.test', run.runId, ms, controller.signal);
  vi.useFakeTimers();
  try {
    expect(pacing.updateWaitMs).toBe(7000);
    for (const [requested, budget] of [
      [pacing.updateWaitMs, 7000],
      [30000, 8000],
    ] as const) {
      const result = poll(requested);
      await vi.advanceTimersByTimeAsync(budget);
      expect(await result).toEqual({
        status: 'waiting',
        message: 'Delivery verification pending.',
      });
    }
    const pending = poll(pacing.updateWaitMs);
    await vi.advanceTimersByTimeAsync(100);
    events.push({ ...events[0]!, actor: 'gmail', kind: 'signal' });
    await vi.advanceTimersByTimeAsync(250);
    expect(await pending).toMatchObject({
      status: 'invited',
      eligible: true,
      version: mail.version,
    });
  } finally {
    events.splice(1);
    vi.useRealTimers();
  }
});

it('withholds the invitation and blocks answers until receipt, then binds every answer to its version', async () => {
  const email = 'alex@example.test';
  expect(await demoUpdates(email)).toEqual({
    status: 'waiting',
    message: 'Delivery verification pending.',
  });
  await demoAnswer(email, 'yes', { version: mail.version });
  events.push({ ...events[0]!, actor: 'gmail', kind: 'signal' });
  expect(await demoUpdates(email)).toMatchObject({
    status: 'invited',
    eligible: true,
    version: mail.version,
  });
  await demoAnswer(email, 'yes');
  await demoAnswer(email, 'yes', { version: crypto.randomUUID() });
  expect(respond).not.toHaveBeenCalled();
  await demoAnswer(email, 'yes', { version: mail.version });
  events.splice(1);
  expect(respond).toHaveBeenCalledExactlyOnceWith('private-id', 'alex', 'yes');
});

it('returns internal review immediately on reads and attempted answers without exposing the reason', async () => {
  run.data.organizer = { hold: 'private details' };
  const expected = {
    status: 'waiting',
    phase: 'dege_review',
    message: 'DEGE paused the plan for internal review. The meetup is unconfirmed.',
  };
  const email = 'alex@example.test';
  respond.mockClear();
  try {
    expect(await waitForUpdate(email, run.runId, 7000, new AbortController().signal)).toEqual(
      expected,
    );
    expect(await demoAnswer(email, 'yes', { runId: run.runId, version: mail.version })).toEqual(
      expected,
    );
    expect(respond).not.toHaveBeenCalled();
  } finally {
    delete run.data.organizer;
  }
});
