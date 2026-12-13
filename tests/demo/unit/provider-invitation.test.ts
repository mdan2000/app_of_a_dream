import { afterEach, expect, it, vi } from 'vitest';
import { shakers } from '@/modules/demo/shakers';
import { tick } from '@/modules/demo/driver';
import { pendingProposal } from '@/modules/demo/proposal';
import { recordSignal } from '../../../scripts/instinct/session';
import type { Run, TimelineEvent } from '@/modules/demo/store';

const run: Run = {
  runId: 'fixture-abc123',
  step: 'venue_reply',
  updatedAt: new Date(),
  data: {
    office: true,
    providerEmail: true,
    city: 'Madrid',
    personId: 'alex',
    ticketId: 'ticket',
    venueId: 'venue',
    round: 0,
    answers: {},
    roles: {},
  },
};
const events: TimelineEvent[] = [];
const stamp = vi.fn();
vi.mock('@/lib/db', () => ({
  withDb: (fn: () => unknown) => fn(),
  prisma: {
    venue: { findUniqueOrThrow: async () => shakers },
    meetingTicket: {
      findUniqueOrThrow: async () => ({
        venue: shakers,
        group: { sharedSlot: 'weekday_evening', slotDateTime: new Date('2026-12-15T18:30Z') },
      }),
    },
    invitation: {
      findMany: async () =>
        ['Alex', 'Sofía', 'Laura', 'James'].map((name, i) => ({
          participantId: name.toLowerCase(),
          invitationId: 'id' + i,
          participant: { name, email: name.toLowerCase() + '@example.test', isSimulated: i > 0 },
        })),
    },
    demoEvent: { upsert: (args: unknown) => stamp(args) },
  },
}));
vi.mock('@/modules/demo/store', () => ({
  latestRun: async () => run,
  listEvents: async () => events,
  addEvent: vi.fn(),
  claimRun: async () => true,
  saveRun: async (_: string, step: Run['step']) => {
    run.step = step;
  },
}));
vi.mock('@/stubs/register', () => ({
  services: () => ({ tickets: { approveMeeting: async () => ({ status: 'approved' }) } }),
}));
afterEach(() => vi.unstubAllEnvs());
it('creates a draft through the host gate and accepts only the matching inbox receipt', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('DEMO_MODE', 'true');
  vi.stubEnv('LOCAL_REHEARSAL', 'true');
  await tick();
  expect(run.data.personEmail).toBeUndefined();
  events.push({
    actor: 'venue',
    kind: 'provider_initial',
    at: new Date().toISOString(),
    body: 'secret host excerpt',
  } as TimelineEvent);
  run.data.nextAt = undefined;
  await tick();
  expect(run.step).toBe('deciding');
  const draft = pendingProposal(run, run.runId, events);
  expect(draft.body).toContain('Alex, Sofía, Laura, James');
  expect(draft.body).toContain('19:30');
  expect(draft.body).not.toContain('secret host excerpt');
  const now = new Date().toISOString();
  await expect(recordSignal(run.runId, now, 'DEGE-WRONG')).rejects.toThrow();
  await expect(
    recordSignal(run.runId, new Date(draft.issued - 1).toISOString(), draft.subject),
  ).rejects.toThrow();
  await expect(
    recordSignal(run.runId, new Date(Date.now() + 60000).toISOString(), draft.subject),
  ).rejects.toThrow();
  expect(stamp).not.toHaveBeenCalled();
  await recordSignal(run.runId, now, draft.subject);
  expect(stamp).toHaveBeenCalledOnce();
});
