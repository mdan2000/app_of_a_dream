/** VenueCatalogue over the `venue` table (my-meetings plan step 4): one transaction, all or nothing. */
import type { PrismaClient } from '@prisma/client';
import { withDb } from '@/lib/db';
import type { VenueCatalogue, VenueEntry } from './venue-file';

export class PrismaVenueCatalogue implements VenueCatalogue {
  constructor(private readonly db: PrismaClient) {}

  async upsertVenues(entries: VenueEntry[]): Promise<{ created: number; updated: number }> {
    return withDb(() =>
      this.db.$transaction(
        async (tx) => {
          let created = 0;
          let updated = 0;
          for (const entry of entries) {
            const found = await tx.venue.findMany({
              where: { city: entry.city, name: entry.name },
              select: { venueId: true },
              take: 2,
            });
            if (found.length > 1) {
              // Which one the file means is unclear: stop and leave every venue as it was.
              throw new Error(
                `There is more than one venue named "${entry.name}" in ${entry.city}`,
              );
            }
            if (found[0]) {
              await tx.venue.update({ where: { venueId: found[0].venueId }, data: entry });
              updated += 1;
            } else {
              await tx.venue.create({ data: entry });
              created += 1;
            }
          }
          return { created, updated };
        },
        { timeout: 30_000 },
      ),
    );
  }
}
