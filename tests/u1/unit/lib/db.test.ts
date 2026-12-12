import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { isConnectionError, isUniqueViolation, withDb } from '@/lib/db';
import { ServiceUnavailable } from '@/lib/errors';

const known = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('db error', { code, clientVersion: '6.19.3' });

describe('db error mapping (NFR10.5)', () => {
  it('maps connection failures to ServiceUnavailable (fail fast, no retry)', async () => {
    let calls = 0;
    const error = await withDb(async () => {
      calls += 1;
      throw new Prisma.PrismaClientInitializationError("Can't reach database server", '6.19.3');
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ServiceUnavailable);
    expect(calls).toBe(1);
    await expect(withDb(() => Promise.reject(known('P1001')))).rejects.toBeInstanceOf(
      ServiceUnavailable,
    );
  });

  it('passes query errors through unchanged and returns results', async () => {
    const unique = known('P2002');
    await expect(withDb(() => Promise.reject(unique))).rejects.toBe(unique);
    expect(await withDb(async () => 42)).toBe(42);
  });

  it('classifies errors', () => {
    expect(isConnectionError(known('P2024'))).toBe(true);
    expect(isConnectionError(known('P2025'))).toBe(false);
    expect(isConnectionError(new Error('x'))).toBe(false);
    expect(isUniqueViolation(known('P2002'))).toBe(true);
    expect(isUniqueViolation(new Error('x'))).toBe(false);
  });
});
