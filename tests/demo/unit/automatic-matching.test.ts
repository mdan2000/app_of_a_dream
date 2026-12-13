import { afterEach, beforeEach, it, expect, vi } from 'vitest';
const db = vi.hoisted(() => ({
  findUnique: vi.fn(),
  createMany: vi.fn(),
  event: vi.fn(),
  latest: vi.fn(),
  save: vi.fn(),
}));
vi.mock('@/lib/db', () => ({
  prisma: { participant: db },
  withDb: (call: () => unknown) => call(),
}));
vi.mock('@/modules/demo/store', () => ({
  latestRun: db.latest,
  listEvents: async () => [{ actor: 'venue', kind: 'provider_initial_wrong' }],
  claimRun: async () => true,
  addEvent: db.event,
  saveRun: db.save,
}));
vi.mock('@/stubs/register', () => ({ services: vi.fn() }));
import { tick } from '@/modules/demo/driver';
beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('LOCAL_REHEARSAL', 'true');
  vi.stubEnv('DEMO_MODE', 'true');
  vi.stubEnv('LLM_MODE', 'fake');
  vi.stubEnv('DEMO_PERSON_EMAIL', 'alex@example.test');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it.each([false, true])(
  'automatically starts matching on profile completion (direct MCP %s)',
  async (directMcp) => {
    const run = { runId: 'abc', step: 'await_profile', data: { directMcp, answers: {} } };
    db.latest.mockResolvedValue(run);
    const profile = { city: 'Madrid', participantId: 'alex', freeSlots: ['weekday_evening'] };
    db.findUnique
      .mockResolvedValueOnce({ ...profile, profileStatus: 'incomplete' })
      .mockResolvedValueOnce({ ...profile, profileStatus: 'complete' });
    expect((await tick())?.step).toBe('await_profile');
    expect(db.createMany).not.toHaveBeenCalled();
    expect((await tick())?.step).toBe('matching');
    expect(db.createMany).toHaveBeenCalledTimes(1);
    expect(db.event).toHaveBeenCalledWith('abc', expect.objectContaining({ kind: 'matching' }));
    expect(db.save).toHaveBeenLastCalledWith(
      'abc',
      'matching',
      expect.objectContaining({ personId: 'alex' }),
    );
  },
);

it.each(['venue_reply', 'confirmed'])(
  'waits for the corresponding Gmail reply at %s without repeating the request',
  async (step) => {
    const run = {
      runId: 'abc',
      step,
      data: { providerEmail: true, finalRequested: step === 'confirmed', answers: {} },
    };
    db.latest.mockResolvedValue(run);
    expect((await tick())?.step).toBe(step);
    expect(db.event).not.toHaveBeenCalled();
  },
);
