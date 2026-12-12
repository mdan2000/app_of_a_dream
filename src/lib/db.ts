import { Prisma, PrismaClient } from '@prisma/client';
import { ServiceUnavailable } from './errors';

/**
 * One Prisma client per process on the pooled DATABASE_URL (Neon pooler in production).
 * Cached on globalThis so Next.js dev reloads do not open new pools.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma: PrismaClient = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

const CONNECTION_ERROR_CODES = new Set(['P1000', 'P1001', 'P1002', 'P1008', 'P1017', 'P2024']);

/** True for errors that mean "the database cannot be reached", as opposed to a bad query. */
export function isConnectionError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) return true;
  if (error instanceof Prisma.PrismaClientRustPanicError) return true;
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return CONNECTION_ERROR_CODES.has(error.code);
  }
  return false;
}

/** Runs a repository call; maps connection failures to ServiceUnavailable (fail fast, no retry). */
export async function withDb<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (isConnectionError(error)) {
      throw new ServiceUnavailable('Database unavailable', { cause: error });
    }
    throw error;
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
