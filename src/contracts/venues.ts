/** C4 — VenueLookup (owned by U4; U1 ships only the types and a skeleton stub). */
import type { City } from './identity';

export interface Venue {
  venueId: string;
  city: City;
  name: string;
  address: string;
  hostName: string;
  pricePerPerson: number;
  /** The place's own map link (https); null or absent keeps the map search link. */
  mapUrl?: string | null;
}

export interface VenueLookup {
  /** Price per person <= cap; never empty because every city has a 0 EUR venue. */
  usableVenues(input: { city: City; budgetCap: number }): Promise<Venue[]>;
  getVenue(input: { venueId: string }): Promise<Venue>;
}
