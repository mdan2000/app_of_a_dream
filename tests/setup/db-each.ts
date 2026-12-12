/**
 * Vitest setupFile for the integration project: points the app's Prisma client at the test
 * database and truncates every registered table that exists before each test.
 */
import { afterAll, beforeEach } from 'vitest';
import { requireTestDatabaseUrl } from './db';

const url = requireTestDatabaseUrl();
process.env.DATABASE_URL = url;
process.env.DIRECT_URL = url;

const { prisma } = await import('@/lib/db');
const { tableRegistry } = await import('@/contracts/tables');
const { resetBus } = await import('@/lib/events');

beforeEach(async () => {
  resetBus();
  const rows = await prisma.$queryRaw<Array<{ table_name: string }>>`
    SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`;
  const existing = new Set(rows.map((r) => r.table_name));
  const names = tableRegistry.map((t) => t.name).filter((n) => existing.has(n));
  if (names.length > 0) {
    await prisma.$executeRawUnsafe(
      `TRUNCATE TABLE ${names.map((n) => `"${n}"`).join(', ')} RESTART IDENTITY CASCADE`,
    );
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});
