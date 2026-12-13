import { afterEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  step: 'confirmed',
  data: { personEmail: { text: 'initial invitation', final: false } },
}));
vi.mock('@/lib/db', () => ({
  prisma: {
    participant: { findUnique: async () => ({ participantId: 'alex', profileStatus: 'complete' }) },
  },
  withDb: (call: () => unknown) => call(),
}));
vi.mock('@/stubs/register', () => ({ services: vi.fn() }));
vi.mock('@/modules/demo/store', () => ({ latestRun: async () => state }));
import { demoUpdates } from '@/modules/demo/agent-status';
afterEach(() => vi.unstubAllEnvs());
it('waits for the final restaurant message before reporting confirmation', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('DEMO_MODE', 'true');
  vi.stubEnv('LOCAL_REHEARSAL', 'true');
  vi.stubEnv('LLM_MODE', 'fake');
  expect(await demoUpdates('alex@example.test')).toEqual({
    status: 'answered',
    phase: 'host_pending',
    message: 'The host has yet to confirm the final headcount.',
  });
  state.step = 'done';
  const ended = { status: 'done', message: 'The process ended without final confirmation.' };
  expect(await demoUpdates('alex@example.test')).toEqual(ended);
  Reflect.deleteProperty(state.data, 'personEmail');
  expect(await demoUpdates('alex@example.test')).toEqual(ended);
  state.data.personEmail = { text: 'Final table for four', final: true };
  expect(await demoUpdates('alex@example.test')).toMatchObject({
    status: 'confirmed',
    email: 'Final table for four',
  });
});

it('unblocks on a changed invitation, expires stale requests and bounds idle waits', async () => {
  const { waitForUpdate } = await import('@/modules/demo/agent-status');
  const controller = new AbortController();
  Object.assign(state, { runId: 'abc', step: 'matching' });
  vi.useFakeTimers();
  try {
    const pending = waitForUpdate('alex@example.test', 'abc', 7000, controller.signal);
    await vi.advanceTimersByTimeAsync(500);
    state.step = 'meeting';
    await vi.advanceTimersByTimeAsync(300);
    expect((await pending).status).toBe('confirmed');
    state.step = 'matching';
    const stale = expect(
      waitForUpdate('alex@example.test', 'abc', 7000, controller.signal),
    ).rejects.toThrow('expired');
    await vi.advanceTimersByTimeAsync(500);
    Object.assign(state, { runId: 'new' });
    await vi.advanceTimersByTimeAsync(300);
    await stale;
    const idle = waitForUpdate('alex@example.test', 'new', 450, controller.signal);
    await vi.advanceTimersByTimeAsync(450);
    expect((await idle).status).toBe('waiting');
  } finally {
    vi.useRealTimers();
  }
});
