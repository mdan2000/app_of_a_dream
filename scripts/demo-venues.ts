/**
 * `npm run demo:venues [-- --confirm]` (my-meetings plan step 4): reads the reviewed real venues
 * in data/venues.json and upserts them by (city, name) into the DATABASE_URL database. Without
 * --confirm it only checks the file and refuses to write. People, groups and meetings are never
 * touched.
 */
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { PrismaVenueCatalogue } from '../src/modules/demo-data/venue-catalogue';
import { importVenues, type VenueCatalogue } from '../src/modules/demo-data/venue-file';

const FILE = 'data/venues.json';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--confirm')) {
    throw new Error('Usage: npm run demo:venues [-- --confirm]');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(FILE, 'utf8'));
  } catch (error) {
    throw new Error(`Could not read ${FILE} as JSON`, { cause: error });
  }
  let db: PrismaClient | null = null;
  // The database is opened only once the file is valid and --confirm was given.
  const catalogue: VenueCatalogue = {
    upsertVenues: (entries) => {
      const url = process.env.DATABASE_URL;
      if (!url) throw new Error('Missing environment variables: DATABASE_URL');
      // Only the host, never the credentials in the URL.
      console.log(`Writing ${entries.length} venues to ${new URL(url).host}`);
      db = new PrismaClient();
      return new PrismaVenueCatalogue(db).upsertVenues(entries);
    },
  };
  try {
    const result = await importVenues(catalogue, raw, { confirm: args.includes('--confirm') });
    console.log('Venues loaded', result);
  } finally {
    await (db as PrismaClient | null)?.$disconnect();
  }
}

await main();
