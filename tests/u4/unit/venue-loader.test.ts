/**
 * My-meetings plan step 4: `npm run demo:venues` reads data/venues.json, checks it, and upserts
 * the venues by (city, name) only when --confirm is passed.
 */
import { describe, expect, it } from 'vitest';
import type { Venue } from '@/contracts/venues';
import { ValidationError } from '@/lib/errors';
import { importVenues, parseVenueFile } from '@/modules/demo-data/venue-file';
import { MemoryVenueCatalogue } from '../fakes/memory-venue-catalogue';
import { venueCatalogueBehaviour } from '../suites/venue-catalogue-suite';

const good = {
  city: 'Madrid',
  name: 'Café Comercial',
  address: 'Glorieta de Bilbao 7',
  hostName: 'Marta',
  pricePerPerson: 6,
  mapUrl: 'https://maps.app.goo.gl/comercial',
};

function fieldOf(raw: unknown): string {
  try {
    parseVenueFile(raw);
  } catch (error) {
    if (error instanceof ValidationError) return error.field;
    throw error;
  }
  throw new Error('expected a ValidationError');
}

describe('parseVenueFile', () => {
  it('accepts a list of complete venues and trims the text', () => {
    expect(parseVenueFile([{ ...good, name: '  Café Comercial ' }])).toEqual([good]);
  });

  it('accepts the review-only source and notes fields and does not keep them', () => {
    const reviewed = { ...good, source: 'https://www.timeout.es/x', notes: 'Price 0 verified.' };
    expect(parseVenueFile([reviewed])).toEqual([good]);
    expect(fieldOf([{ ...good, source: 'not a link' }])).toBe('venues[0].source');
  });

  it.each([
    ['not a list', { venues: [good] }, 'venues'],
    ['an empty list', [], 'venues'],
    ['a city outside the demo', [{ ...good, city: 'Bilbao' }], 'venues[0].city'],
    ['an empty name', [good, { ...good, name: ' ' }], 'venues[1].name'],
    ['a missing address', [{ ...good, address: undefined }], 'venues[0].address'],
    ['a missing host', [{ ...good, hostName: undefined }], 'venues[0].hostName'],
    ['a negative price', [{ ...good, pricePerPerson: -1 }], 'venues[0].pricePerPerson'],
    ['a price with cents', [{ ...good, pricePerPerson: 6.5 }], 'venues[0].pricePerPerson'],
    ['a missing place link', [{ ...good, mapUrl: undefined }], 'venues[0].mapUrl'],
    [
      'a place link that is not https',
      [{ ...good, mapUrl: 'http://x.example' }],
      'venues[0].mapUrl',
    ],
    ['a script link', [{ ...good, mapUrl: 'javascript:alert(1)' }], 'venues[0].mapUrl'],
    ['an unknown field', [{ ...good, rating: 5 }], 'venues[0]'],
  ])('refuses %s, naming the field', (_label, raw, field) => {
    expect(fieldOf(raw)).toBe(field);
  });

  it('refuses the same city and name twice in the file', () => {
    expect(fieldOf([good, { ...good, address: 'Elsewhere 1' }])).toBe('venues[1].name');
    expect(parseVenueFile([good, { ...good, city: 'Sevilla' }])).toHaveLength(2);
  });
});

describe('importVenues', () => {
  it('checks the file but writes nothing without --confirm', async () => {
    const catalogue = new MemoryVenueCatalogue();
    await expect(importVenues(catalogue, [good], { confirm: false })).rejects.toThrow(/--confirm/);
    expect(catalogue.venues).toEqual([]);
    await expect(
      importVenues(catalogue, [{ ...good, mapUrl: 'x' }], { confirm: false }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('upserts with --confirm and says how many were created and updated', async () => {
    const catalogue = new MemoryVenueCatalogue();
    expect(await importVenues(catalogue, [good], { confirm: true })).toEqual({
      venues: 1,
      created: 1,
      updated: 0,
    });
    expect(catalogue.venues).toEqual([{ ...good, venueId: expect.any(String) }]);
  });
});

describe('VenueCatalogue (in-memory fake)', () => {
  venueCatalogueBehaviour(() => {
    const venues: Venue[] = [];
    return {
      catalogue: new MemoryVenueCatalogue(venues),
      addVenue: async (venue) => {
        const row = { mapUrl: null, ...venue, venueId: `v${venues.length + 1}` };
        venues.push(row);
        return row;
      },
      venues: async () => venues.map((v) => ({ ...v })),
      peopleAndMeetings: async () => ({ participants: 0, invitations: 0 }),
    };
  });
});
