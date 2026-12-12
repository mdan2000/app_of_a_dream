import { randomUUID } from 'node:crypto';
import type { Venue } from '@/contracts/venues';
import type { VenueCatalogue, VenueEntry } from '@/modules/demo-data/venue-file';

/** In-memory VenueCatalogue over a venue list (all-or-nothing, like the Postgres transaction). */
export class MemoryVenueCatalogue implements VenueCatalogue {
  constructor(readonly venues: Venue[] = []) {}

  async upsertVenues(entries: VenueEntry[]) {
    const matches = entries.map((e) => {
      const found = this.venues.filter((v) => v.city === e.city && v.name === e.name);
      if (found.length > 1) {
        throw new Error(`There is more than one venue named "${e.name}" in ${e.city}`);
      }
      return found[0];
    });
    let created = 0;
    let updated = 0;
    entries.forEach((e, k) => {
      const match = matches[k];
      if (match) {
        Object.assign(match, e);
        updated += 1;
      } else {
        this.venues.push({ ...e, venueId: randomUUID() });
        created += 1;
      }
    });
    return { created, updated };
  }
}
