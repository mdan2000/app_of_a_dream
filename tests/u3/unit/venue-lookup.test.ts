import type { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { NotFound } from '@/lib/errors';
import { PrismaVenueLookup } from '@/modules/meetings/venues';

const row = {
  venueId: 'v1',
  city: 'Madrid',
  name: 'Biblioteca Café',
  address: 'Calle de Atocha 10',
  hostName: 'Lucía',
  pricePerPerson: 0,
};

function client(found: typeof row | null) {
  const venue = {
    findMany: vi.fn().mockResolvedValue([row]),
    findUnique: vi.fn().mockResolvedValue(found),
  };
  return { db: { venue } as unknown as PrismaClient, venue };
}

describe('Venue lookup stub: the queries it sends (C4)', () => {
  it('asks for the city, price <= cap, cheapest first', async () => {
    const { db, venue } = client(row);
    const usable = await new PrismaVenueLookup(db).usableVenues({ city: 'Madrid', budgetCap: 12 });
    expect(venue.findMany).toHaveBeenCalledWith({
      where: { city: 'Madrid', pricePerPerson: { lte: 12 } },
      orderBy: { pricePerPerson: 'asc' },
    });
    expect(usable).toEqual([row]);
  });

  it('gets one venue, or NotFound', async () => {
    expect(await new PrismaVenueLookup(client(row).db).getVenue({ venueId: 'v1' })).toEqual(row);
    await expect(
      new PrismaVenueLookup(client(null).db).getVenue({ venueId: 'nope' }),
    ).rejects.toBeInstanceOf(NotFound);
  });
});
