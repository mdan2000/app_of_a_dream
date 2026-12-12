/**
 * My-meetings plan step 4 (`npm run demo:venues`): the reviewed real venues in data/venues.json,
 * checked at the boundary and upserted by (city, name). People and meetings are never touched.
 */
import { z } from 'zod';
import { DEMO_CITIES } from '@/contracts/identity';
import { ValidationError } from '@/lib/errors';

const venueEntrySchema = z
  .object({
    city: z.enum(DEMO_CITIES, { error: 'Use Madrid, Barcelona, Valencia or Sevilla' }),
    name: z.string().trim().min(1, 'Enter the venue name').max(200),
    address: z.string().trim().min(1, 'Enter the address').max(300),
    hostName: z.string().trim().min(1, 'Enter the host name').max(200),
    pricePerPerson: z
      .number()
      .int('Use whole euros')
      .min(0, 'The price cannot be negative')
      .max(1000),
    mapUrl: z
      .url({ protocol: /^https$/, error: 'Use the place link, starting with https://' })
      .max(2000),
    // Review-only: where the venue was checked and what was found. Never stored.
    source: z.url({ error: 'Use a link to where the venue was checked' }).max(2000).optional(),
    notes: z.string().max(4000).optional(),
  })
  .strict()
  .transform(({ source: _source, notes: _notes, ...venue }) => venue);

export const venueFileSchema = z
  .array(venueEntrySchema, { error: 'The file must be a list of venues' })
  .min(1, 'The file has no venues')
  .superRefine((venues, ctx) => {
    const seen = new Set<string>();
    venues.forEach((venue, index) => {
      const key = `${venue.city}\u0000${venue.name}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'name'],
          message: `"${venue.name}" is listed twice for ${venue.city}`,
        });
      }
      seen.add(key);
    });
  });

export type VenueEntry = z.output<typeof venueEntrySchema>;

/** Where the venues are written: upsert by (city, name), all or nothing. */
export interface VenueCatalogue {
  upsertVenues(entries: VenueEntry[]): Promise<{ created: number; updated: number }>;
}

/** venues[3].mapUrl, venues[0], or venues for the file as a whole. */
function fieldName(path: ReadonlyArray<PropertyKey>): string {
  return path.reduce<string>(
    (name, part) => (typeof part === 'number' ? `${name}[${part}]` : `${name}.${String(part)}`),
    'venues',
  );
}

/** Checks the parsed JSON; the first problem becomes a ValidationError naming the field. */
export function parseVenueFile(raw: unknown): VenueEntry[] {
  const result = venueFileSchema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0]!;
    throw new ValidationError(fieldName(issue.path), issue.message);
  }
  return result.data;
}

/** Checks the file always; writes only with confirm (the script's --confirm flag). */
export async function importVenues(
  catalogue: VenueCatalogue,
  raw: unknown,
  options: { confirm: boolean },
): Promise<{ venues: number; created: number; updated: number }> {
  const venues = parseVenueFile(raw);
  if (!options.confirm) {
    throw new Error(
      `${venues.length} venues are valid. Nothing was written: pass --confirm to write them.`,
    );
  }
  return { venues: venues.length, ...(await catalogue.upsertVenues(venues)) };
}
