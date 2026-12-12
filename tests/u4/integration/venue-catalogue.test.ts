import { describe } from 'vitest';
import type { Venue } from '@/contracts/venues';
import { prisma } from '@/lib/db';
import { PrismaVenueCatalogue } from '@/modules/demo-data/venue-catalogue';
import { venueCatalogueBehaviour } from '../suites/venue-catalogue-suite';

const asVenue = (row: Omit<Venue, 'city'> & { city: string }) => row as Venue;

describe('VenueCatalogue on real Postgres (migration 20261212210000_venue_map_url)', () => {
  venueCatalogueBehaviour(() => ({
    catalogue: new PrismaVenueCatalogue(prisma),
    addVenue: async (venue) => asVenue(await prisma.venue.create({ data: venue })),
    venues: async () => (await prisma.venue.findMany()).map(asVenue),
    peopleAndMeetings: async () => ({
      participants: await prisma.participant.count(),
      invitations: await prisma.invitation.count(),
    }),
  }));
});
