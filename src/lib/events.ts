import type { EventContext, EventHandler, EventMap, EventName } from '@/contracts/events';
import { log } from './log';

/**
 * C3 typed in-process event bus. Handlers run after the publisher's write, one after another.
 * A failing handler is logged and never thrown into the publishing request (NFR10.6);
 * handlers are idempotent by entity id so a later reconcile can re-run them.
 */
type AnyHandler = (payload: never, ctx: EventContext) => void | Promise<void>;
const handlers = new Map<EventName, AnyHandler[]>();

export function subscribe<E extends EventName>(name: E, handler: EventHandler<E>): () => void {
  const list = handlers.get(name) ?? [];
  list.push(handler as AnyHandler);
  handlers.set(name, list);
  return () => {
    const current = handlers.get(name) ?? [];
    handlers.set(
      name,
      current.filter((h) => h !== (handler as AnyHandler)),
    );
  };
}

export async function publish<E extends EventName>(
  name: E,
  payload: EventMap[E],
  ctx: EventContext = {},
): Promise<void> {
  for (const handler of [...(handlers.get(name) ?? [])]) {
    try {
      await (handler as EventHandler<E>)(payload, ctx);
    } catch (error) {
      log.error('event.handler_failed', {
        requestId: ctx.requestId,
        detail: { name, payload, error },
      });
    }
  }
}

/** Removes every handler (tests, and re-registration at start-up). */
export function resetBus(): void {
  handlers.clear();
}
