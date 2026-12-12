import { describe, expect, it } from 'vitest';
import { verifyInternalToken } from '@/lib/internal-token';

describe('internal token (C6)', () => {
  it('accepts the exact token', () => {
    expect(verifyInternalToken('s3cret-token', 's3cret-token')).toBe(true);
  });

  it('rejects a different token, including one of another length', () => {
    expect(verifyInternalToken('s3cret-tokeX', 's3cret-token')).toBe(false);
    expect(verifyInternalToken('short', 's3cret-token')).toBe(false);
  });

  it('rejects a missing token or an unconfigured expected token', () => {
    expect(verifyInternalToken(null, 's3cret-token')).toBe(false);
    expect(verifyInternalToken('', '')).toBe(false);
  });
});
