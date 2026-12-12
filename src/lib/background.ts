/**
 * Work that must not hold up the response (a matching round can take up to a minute). Inside a
 * request it runs after the response with Next's `after()`, which keeps the function alive up to
 * the route's maxDuration. Outside a request (tests, scripts) `after()` throws, so the task runs
 * inline and the caller can await it, which keeps tests deterministic.
 */
import { after } from 'next/server';
import { log } from './log';

export type RunInBackground = (name: string, task: () => Promise<unknown>) => Promise<void>;

export const runAfterResponse: RunInBackground = async (name, task) => {
  const guarded = async () => {
    try {
      await task();
    } catch (error) {
      log.error('background.failed', { detail: { name, error } });
    }
  };
  try {
    after(guarded);
  } catch {
    await guarded();
  }
};

/** Runs the task now and waits for it (default for in-memory wiring and tests). */
export const runInline: RunInBackground = async (_name, task) => {
  await task();
};
