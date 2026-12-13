/**
 * Demo mode: personal agents are chat agents. They do not wake up when an email arrives, so the
 * agent stays in its turn instead: each get_updates (or inbox read) waits for news for a while,
 * moving the story on as it waits, and returns as soon as there is something to do or to tell.
 * The agent calls it again until the meetup is settled.
 */
import type { DemoUpdate } from './agent-status';

/** Statuses the agent acts on (or reports); the others mean "keep waiting". */
const NEWS: ReadonlySet<DemoUpdate['status']> = new Set([
  'not_joined',
  'invited',
  'confirmed',
  'done',
]);

export const WAIT_MS = 25_000;
const POLL_MS = 2_500;

export interface WaitDeps {
  read: () => Promise<DemoUpdate>;
  /** Moves the story on (the driver's tick); failures are ignored, the next read still runs. */
  advance: () => Promise<unknown>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export async function waitForNews(deps: WaitDeps, timeoutMs = WAIT_MS): Promise<DemoUpdate> {
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  const until = now() + timeoutMs;
  for (;;) {
    await deps.advance().catch(() => undefined);
    const update = await deps.read();
    if (update.phase === 'dege_review' || NEWS.has(update.status) || now() + POLL_MS > until)
      return update;
    await sleep(POLL_MS);
  }
}
