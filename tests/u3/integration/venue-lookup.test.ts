import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/db';
import { NotFound } from '@/lib/errors';
import { PrismaVenueLookup } from '@/modules/meetings/venues';

const lookup = new PrismaVenueLookup(prisma);
const venue = (city: 'Madrid' | 'Sevilla', name: string, pricePerPerson: number) =>
  prisma.venue.create({
    data: { city, name, address: 'Calle 1', hostName: 'Lola', pricePerPerson },
  });

describe('Venue lookup stub on real Postgres (C4, temporary until U4)', () => {
  it('lists venues in the city at or under the cap, cheapest first', async () => {
    await venue('Madrid', 'Caro', 30);
    await venue('Madrid', 'Gratis', 0);
    await venue('Madrid', 'Medio', 10);
    await venue('Sevilla', 'Otra ciudad', 0);
    const usable = await lookup.usableVenues({ city: 'Madrid', budgetCap: 10 });
    expect(usable.map((v) => v.name)).toEqual(['Gratis', 'Medio']);
    expect(usable[0]).toMatchObject({ city: 'Madrid', pricePerPerson: 0, hostName: 'Lola' });
  });

  it('gets one venue by id', async () => {
    const row = await venue('Sevilla', 'Patio', 5);
    expect(await lookup.getVenue({ venueId: row.venueId })).toMatchObject({ name: 'Patio' });
  });

  it('throws NotFound for an unknown venue', async () => {
    await expect(lookup.getVenue({ venueId: 'nope' })).rejects.toBeInstanceOf(NotFound);
  });
});
