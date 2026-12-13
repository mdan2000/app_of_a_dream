import { describe, expect, it } from 'vitest';
import type { DemoUpdate } from '@/modules/demo/agent-status';
import { waitForNews } from '@/modules/demo/wait';

const update = (status: DemoUpdate['status']): DemoUpdate => ({ status, message: status });

function clock() {
  let t = 0;
  return { now: () => t, sleep: async (ms: number) => void (t += ms) };
}

describe('waitForNews', () => {
  it('returns at once when there is something to do', async () => {
    let advanced = 0;
    const result = await waitForNews({
      ...clock(),
      read: async () => update('invited'),
      advance: async () => void advanced++,
    });
    expect(result.status).toBe('invited');
    expect(advanced).toBe(1);
  });

  it('keeps moving the story on while waiting, until news arrives', async () => {
    const statuses: DemoUpdate['status'][] = ['waiting', 'waiting', 'answered', 'confirmed'];
    let advanced = 0;
    const result = await waitForNews({
      ...clock(),
      read: async () => update(statuses.shift()!),
      advance: async () => void advanced++,
    });
    expect(result.status).toBe('confirmed');
    expect(advanced).toBe(4);
  });

  it('gives up after the timeout with the latest status', async () => {
    const result = await waitForNews(
      { ...clock(), read: async () => update('waiting'), advance: async () => undefined },
      10_000,
    );
    expect(result.status).toBe('waiting');
  });

  it('still reads when moving the story on fails', async () => {
    const result = await waitForNews({
      ...clock(),
      read: async () => update('done'),
      advance: () => Promise.reject(new Error('busy')),
    });
    expect(result.status).toBe('done');
  });
});
