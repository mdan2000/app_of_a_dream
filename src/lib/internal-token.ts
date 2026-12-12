import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Constant-time check of the X-Internal-Token header (C6). Both sides are hashed first so the
 * comparison takes the same time whatever the length of the given token.
 */
export function verifyInternalToken(given: string | null | undefined, expected: string): boolean {
  if (!given || !expected) return false;
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}
