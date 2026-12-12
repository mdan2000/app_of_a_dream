import type { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { tableRegistry } from '../../contracts/tables';
import { slotToRow } from '../identity/repository';
import type { DemoData } from './dataset';

export async function resetDemo(db: PrismaClient, data: DemoData) {
  const email = 'approver@example.com';
  const passwordHash = await bcrypt.hash('local-demo-only', 10);
  return db.$transaction(
    async (tx) => {
      const [target] = await tx.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
      if (
        target?.name !== 'app_demo' &&
        !(
          process.env.NODE_ENV === 'test' &&
          process.env.TEST_DATABASE_URL === process.env.DATABASE_URL
        )
      )
        throw new Error('Refusing to reset a non-demo database');
      const tables = await tx.$queryRaw<
        { tablename: string }[]
      >`SELECT tablename FROM pg_tables WHERE schemaname='public'`;
      const existing = new Set(tables.map((t) => t.tablename));
      // Only trusted registry identifiers. Fail closed if a new FK is missing from the registry.
      const names = tableRegistry
        .filter((t) => existing.has(t.name) && !t.keptOnReset && t.name !== 'approver_account')
        .map((t) => `public."${t.name}"`);
      await tx.$executeRawUnsafe('TRUNCATE TABLE ' + names.join(', '));
      await tx.approverAccount.upsert({
        where: { email },
        create: { email, displayName: 'Demo approver', passwordHash },
        update: { passwordHash },
      });
      await tx.venue.createMany({ data: data.venues });
      // Write the complete pool directly. Only real onboarding should emit profile.completed.
      await tx.participant.createMany({
        data: data.people.map((p, i) => ({
          ...p,
          createdAt: new Date(Date.UTC(2026, 0, 1) + i),
          freeSlots: p.freeSlots.map(slotToRow),
        })),
      });
      const participants = await tx.participant.count({
        where: { profileStatus: 'complete', isSimulated: true },
      });
      const venues = await tx.venue.count();
      const rounds = await tx.matchingRound.count();
      const invitations = await tx.invitation.count();
      if (
        participants !== data.people.length ||
        venues !== data.venues.length ||
        rounds ||
        invitations
      )
        throw new Error('Demo verification failed');
      return { participants, venues, rounds, invitations };
    },
    { timeout: 15000 },
  );
}
