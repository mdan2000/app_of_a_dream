import { describe, expect, it } from 'vitest';
import { createLogger, maskEmail } from '@/lib/log';

function capture() {
  const lines: string[] = [];
  const logger = createLogger((line) => lines.push(line));
  return {
    lines,
    logger,
    parsed: () => lines.map((l) => JSON.parse(l) as Record<string, unknown>),
  };
}

describe('log', () => {
  it('masks emails', () => {
    expect(maskEmail('ana@example.com')).toBe('a***@example.com');
    const { logger, lines } = capture();
    logger.info('participant.signed_in', { detail: { email: 'rafael@example.com' } });
    expect(lines[0]).not.toContain('rafael@example.com');
    expect(lines[0]).toContain('r***@example.com');
  });

  it('never writes passwords, cookies or tokens', () => {
    const { logger, lines } = capture();
    logger.warn('approver.denied', {
      detail: {
        password: 'hunter2-secret',
        cookie: 'session=abc.def',
        token: 'tok-123',
        nested: { authorization: 'Bearer zzz', apiKey: 'k-1' },
      },
    });
    for (const secret of ['hunter2-secret', 'session=abc.def', 'tok-123', 'Bearer zzz', 'k-1']) {
      expect(lines[0]).not.toContain(secret);
    }
  });

  it('writes one JSON line with ts, level, event and requestId', () => {
    const { logger, parsed } = capture();
    logger.error('db.unavailable', { requestId: 'req-1', role: 'participant' });
    const [entry] = parsed();
    expect(entry).toMatchObject({ level: 'error', event: 'db.unavailable', requestId: 'req-1' });
    expect(typeof entry?.ts).toBe('string');
  });

  it('serialises errors by name and message without stack secrets', () => {
    const { logger, parsed } = capture();
    logger.error('handler.failed', { detail: { error: new Error('boom for ana@example.com') } });
    const detail = parsed()[0]?.detail as { error: { name: string; message: string } };
    expect(detail.error.name).toBe('Error');
    expect(detail.error.message).toBe('boom for a***@example.com');
  });
});
