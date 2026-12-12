import { describe, expect, it } from 'vitest';
import { safeRequestId } from '@/lib/http';

describe('safeRequestId (review R-02)', () => {
  it('keeps a short id made of safe characters', () => {
    expect(safeRequestId('abc-123_DEF')).toBe('abc-123_DEF');
  });

  it('replaces a missing id with a generated uuid', () => {
    expect(safeRequestId(null)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('replaces an id longer than 64 characters', () => {
    const id = safeRequestId('a'.repeat(65));
    expect(id).not.toBe('a'.repeat(65));
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('replaces an id with unsafe characters such as line breaks', () => {
    expect(safeRequestId('ok\r\nInjected: yes')).toMatch(/^[0-9a-f-]{36}$/);
  });
});
