import { beforeEach, describe, expect, it } from 'vitest';
import { publish, resetBus, subscribe } from '@/lib/events';
import { setLogSink } from '@/lib/log';

describe('event bus (C3)', () => {
  let lines: string[];

  beforeEach(() => {
    resetBus();
    lines = [];
    setLogSink((line) => lines.push(line));
  });

  it('calls subscribed handlers with the payload after publish', async () => {
    const seen: unknown[] = [];
    subscribe('profile.completed', (payload) => {
      seen.push(payload);
    });
    await publish('profile.completed', { participantId: 'p1', city: 'Madrid' });
    expect(seen).toEqual([{ participantId: 'p1', city: 'Madrid' }]);
  });

  it('logs a throwing handler and does not throw into the publisher', async () => {
    subscribe('profile.completed', () => {
      throw new Error('handler exploded');
    });
    await expect(
      publish('profile.completed', { participantId: 'p1', city: 'Madrid' }, { requestId: 'r-9' }),
    ).resolves.toBeUndefined();
    const entry = JSON.parse(lines.at(-1)!) as Record<string, unknown>;
    expect(entry).toMatchObject({
      level: 'error',
      event: 'event.handler_failed',
      requestId: 'r-9',
    });
    expect(JSON.stringify(entry)).toContain('profile.completed');
  });

  it('still runs the other handlers when one fails', async () => {
    const order: string[] = [];
    subscribe('group.formed', async () => {
      order.push('first');
      throw new Error('nope');
    });
    subscribe('group.formed', () => {
      order.push('second');
    });
    await publish('group.formed', {
      groupId: 'g1',
      city: 'Madrid',
      memberIds: ['a', 'b', 'c'],
      sharedSlot: 'weekday-evening',
      slotDateTime: '2026-12-15T19:30:00.000Z',
      budgetCap: 10,
      reason: 'Skeleton match',
    });
    expect(order).toEqual(['first', 'second']);
  });

  it('does not call handlers of other events, and unsubscribe stops delivery', async () => {
    let count = 0;
    const off = subscribe('meeting.approved', () => {
      count += 1;
    });
    await publish('profile.completed', { participantId: 'p1', city: 'Madrid' });
    await publish('meeting.approved', { ticketId: 't', groupId: 'g', venueId: 'v' });
    off();
    await publish('meeting.approved', { ticketId: 't', groupId: 'g', venueId: 'v' });
    expect(count).toBe(1);
  });

  it('passes the correlation context to handlers', async () => {
    let requestId: string | undefined;
    subscribe('profile.completed', (_payload, ctx) => {
      requestId = ctx.requestId;
    });
    await publish(
      'profile.completed',
      { participantId: 'p1', city: 'Madrid' },
      { requestId: 'r-1' },
    );
    expect(requestId).toBe('r-1');
  });
});
