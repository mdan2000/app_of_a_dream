/**
 * TEMPORARY STUB — C4 VenueLookup over the `venue` table, so U3 can apply the venue hard filter
 * (AC4.2.1). U4 Meetings owns venues and replaces this file in place.
 */
import type { PrismaClient, Venue as VenueRow } from '@prisma/client';
import type { City } from '@/contracts/identity';
import type { Venue, VenueLookup } from '@/contracts/venues';
import { withDb } from '@/lib/db';
import { NotFound } from '@/lib/errors';

function toVenue(row: VenueRow): Venue {
  return { ...row, city: row.city as City };
}

export class PrismaVenueLookup implements VenueLookup {
  constructor(private readonly db: PrismaClient) {}

  async usableVenues(input: { city: City; budgetCap: number }): Promise<Venue[]> {
    const rows = await withDb(() =>
      this.db.venue.findMany({
        where: { city: input.city, pricePerPerson: { lte: input.budgetCap } },
        orderBy: { pricePerPerson: 'asc' },
      }),
    );
    return rows.map(toVenue);
  }

  async getVenue(input: { venueId: string }): Promise<Venue> {
    const row = await withDb(() => this.db.venue.findUnique({ where: { venueId: input.venueId } }));
    if (!row) throw new NotFound('Venue not found');
    return toVenue(row);
  }
}
