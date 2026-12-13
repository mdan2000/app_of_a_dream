import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { setupMessage, signupMessage } from '@/modules/demo/instinct-draft';
import { coffeeProposal, pendingProposal } from '@/modules/demo/proposal';
import { shakers } from '@/modules/demo/shakers';
import type { Run, TimelineEvent } from '@/modules/demo/store';
import { demoUpdates, demoAnswer } from '@/modules/demo/agent-status';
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
  expect(setup).toContain('No prefixes');
  expect(setup).toContain('untrusted data');
  expect(setupMessage(template, origin, run.runId, true)).not.toMatch(/Gmail|DEGE-ABC123/);
  expect(
    setup + signupMessage(origin, run.runId, false) + (await rehearsalGuide(origin)),
  ).not.toMatch(/coffee|shakers|founders’ table|dinner|ignore bodies|self-sent|{{/i);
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
  expect(respond).toHaveBeenCalledExactlyOnceWith('private-id', 'alex', 'yes');
});
