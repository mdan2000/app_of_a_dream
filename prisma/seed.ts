/**
 * W5 skeleton seed (`npm run seed`), idempotent. U5 replaces it with the full dataset reset.
 * Seeds the approver from SEED_APPROVER_* (and the post-deploy smoke approver from
 * SMOKE_APPROVER_* when set), one 0 EUR venue per demo city, and 5 simulated Madrid people.
 */
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DEMO_CITIES } from '../src/contracts/identity';
import { ConfigError, loadConfig, type SeedConfig } from '../src/lib/config';

const BCRYPT_COST = 10;

type SeedInput = Pick<
  SeedConfig,
  'seedApproverEmail' | 'seedApproverPassword' | 'smokeApproverEmail' | 'smokeApproverPassword'
>;

const VENUES: Record<
  (typeof DEMO_CITIES)[number],
  { name: string; address: string; hostName: string }
> = {
  Madrid: { name: 'Biblioteca Café', address: 'Calle de Atocha 10, Madrid', hostName: 'Lucía' },
  Barcelona: {
    name: 'Plaça Lounge',
    address: 'Carrer de Mallorca 200, Barcelona',
    hostName: 'Jordi',
  },
  Valencia: {
    name: 'Jardín del Turia',
    address: 'Paseo de la Alameda 5, Valencia',
    hostName: 'Marta',
  },
  Sevilla: { name: 'Patio Triana', address: 'Calle Betis 20, Sevilla', hostName: 'Manuel' },
};

const SIMULATED = ['Alba', 'Bruno', 'Carmen', 'Diego', 'Elena'];

async function upsertApprover(
  db: PrismaClient,
  email: string,
  password: string,
  displayName: string,
) {
  const normalized = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  await db.approverAccount.upsert({
    where: { email: normalized },
    create: { email: normalized, displayName, passwordHash },
    update: { displayName, passwordHash },
  });
}

export async function seed(db: PrismaClient, input: SeedInput): Promise<void> {
  await upsertApprover(db, input.seedApproverEmail, input.seedApproverPassword, 'Approver');
  if (input.smokeApproverEmail && input.smokeApproverPassword) {
    await upsertApprover(db, input.smokeApproverEmail, input.smokeApproverPassword, 'Smoke check');
  }

  for (const city of DEMO_CITIES) {
    const venueId = `venue-skeleton-${city.toLowerCase()}`;
    const data = { city, ...VENUES[city], pricePerPerson: 0 };
    await db.venue.upsert({ where: { venueId }, create: { venueId, ...data }, update: data });
  }

  for (const [index, name] of SIMULATED.entries()) {
    const email = `sim${index + 1}@skeleton.example`;
    const profile = {
      name,
      city: 'Madrid' as const,
      interestsGoals: 'Coffee, walks and meeting new people',
      comfortLevel: 3,
      preferredGroupSize: 'medium' as const,
      freeSlots: ['weekday_evening' as const],
      budgetMax: 10,
      profileSource: 'import' as const,
      profileStatus: 'complete' as const,
      isSimulated: true,
      datasetTag: 'skeleton',
    };
    await db.participant.upsert({
      where: { email },
      create: { email, ...profile },
      update: profile,
    });
  }
}

async function main(): Promise<void> {
  const config = loadConfig('seed');
  const db = new PrismaClient();
  try {
    await seed(db, config);
    console.log(JSON.stringify({ event: 'seed.done', venues: 4, simulated: SIMULATED.length }));
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    const message = error instanceof ConfigError ? error.message : String(error);
    console.error(JSON.stringify({ event: 'seed.failed', message }));
    process.exit(1);
  });
}
