/**
 * VenueCatalogue behaviour (my-meetings plan step 4: `npm run demo:venues`), shared by the
 * in-memory unit run (tests/u4/unit/venue-loader.test.ts) and the real-Postgres integration run
 * (tests/u4/integration/venue-catalogue.test.ts).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Venue } from '@/contracts/venues';
import type { VenueCatalogue, VenueEntry } from '@/modules/demo-data/venue-file';

export interface VenueCatalogueWorld {
  catalogue: VenueCatalogue;
  addVenue(venue: Omit<Venue, 'venueId'>): Promise<Venue>;
  /** Every venue row, as stored. */
  venues(): Promise<Venue[]>;
  /** How many participants and invitations exist (the loader must not touch them). */
  peopleAndMeetings(): Promise<{ participants: number; invitations: number }>;
}

const entry = (overrides: Partial<VenueEntry> = {}): VenueEntry => ({
  city: 'Madrid',
  name: 'Café Comercial',
  address: 'Glorieta de Bilbao 7',
  hostName: 'Marta',
  pricePerPerson: 6,
  mapUrl: 'https://maps.app.goo.gl/comercial',
  ...overrides,
});

export function venueCatalogueBehaviour(
  makeWorld: () => VenueCatalogueWorld | Promise<VenueCatalogueWorld>,
) {
  let world: VenueCatalogueWorld;

  beforeEach(async () => {
    world = await makeWorld();
  });

  describe('upsertVenues', () => {
    it('creates new venues with their place links', async () => {
      const result = await world.catalogue.upsertVenues([
        entry(),
        entry({ city: 'Sevilla', name: 'La Fresquita', mapUrl: 'https://maps.app.goo.gl/f' }),
      ]);
      expect(result).toEqual({ created: 2, updated: 0 });
      const rows = await world.venues();
      expect(rows).toHaveLength(2);
      expect(rows.find((v) => v.name === 'Café Comercial')).toMatchObject({
        city: 'Madrid',
        address: 'Glorieta de Bilbao 7',
        hostName: 'Marta',
        pricePerPerson: 6,
        mapUrl: 'https://maps.app.goo.gl/comercial',
      });
    });

    it('updates the venue with the same city and name in place (same id), and is repeatable', async () => {
      const old = await world.addVenue({
        city: 'Madrid',
        name: 'Café Comercial',
        address: 'Old address',
        hostName: 'Old host',
        pricePerPerson: 0,
      });
      const sameNameElsewhere = await world.addVenue({
        city: 'Valencia',
        name: 'Café Comercial',
        address: 'Colón 1',
        hostName: 'Pau',
        pricePerPerson: 3,
      });
      expect(await world.catalogue.upsertVenues([entry()])).toEqual({ created: 0, updated: 1 });
      expect(await world.catalogue.upsertVenues([entry()])).toEqual({ created: 0, updated: 1 });
      const rows = await world.venues();
      expect(rows).toHaveLength(2);
      expect(rows.find((v) => v.venueId === old.venueId)).toMatchObject({
        address: 'Glorieta de Bilbao 7',
        hostName: 'Marta',
        pricePerPerson: 6,
        mapUrl: 'https://maps.app.goo.gl/comercial',
      });
      expect(rows.find((v) => v.venueId === sameNameElsewhere.venueId)).toMatchObject({
        address: 'Colón 1',
        mapUrl: null,
      });
    });

    it('leaves other venues, people and meetings alone', async () => {
      const kept = await world.addVenue({
        city: 'Madrid',
        name: 'Biblioteca',
        address: 'Atocha 10',
        hostName: 'Lucía',
        pricePerPerson: 0,
      });
      const before = await world.peopleAndMeetings();
      await world.catalogue.upsertVenues([entry()]);
      expect((await world.venues()).find((v) => v.venueId === kept.venueId)).toMatchObject({
        name: 'Biblioteca',
        address: 'Atocha 10',
      });
      expect(await world.peopleAndMeetings()).toEqual(before);
    });

    it('refuses (and writes nothing) when two stored venues share the city and name', async () => {
      for (const address of ['A 1', 'B 2']) {
        await world.addVenue({
          city: 'Madrid',
          name: 'Twin',
          address,
          hostName: 'h',
          pricePerPerson: 0,
        });
      }
      await expect(
        world.catalogue.upsertVenues([entry({ name: 'Fresh' }), entry({ name: 'Twin' })]),
      ).rejects.toThrow(/more than one venue named "Twin" in Madrid/);
      expect((await world.venues()).map((v) => v.name).sort()).toEqual(['Twin', 'Twin']);
    });
  });
}
