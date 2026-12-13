import type { Mail, Step } from './journey';
import type { Threads } from './exchange';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildDataset } from '@/modules/demo-data/dataset';
import { byCity, sharedSlots, budgetCap } from '@/modules/matching/filters';
import { ruleGroup } from '@/modules/matching/rule-grouper';
import venues from '../../../../data/venues.json';
export type Guest = {
  profileId?: string;
  name: string;
  interest: string;
  offer: string;
  status: string;
};
export type Meeting = {
  id: string;
  title: string;
  city: string;
  status: string;
  detail: string;
  guests: Guest[];
  venue: string;
  log: string[];
  threads?: Threads;
  provider?: boolean;
  mail?: Mail[];
  steps?: Step[];
  decisions?: Record<string, string>[];
  placeStatus?: string;
  source: 'Proposal' | 'Instinct';
};
// Read-only projection. No invitations or persistence in the active rehearsal.
export function proposals(): Meeting[] {
  const { people } = buildDataset(
    'live',
    JSON.parse(
      readFileSync(join(process.cwd(), 'kit_hackathon_networking/json/respuestas.json'), 'utf8'),
    ),
  );
  const rows: Meeting[] = [];
  for (const [city, pool] of byCity(people.map((p) => ({ ...p, budgetMax: p.budgetMax ?? 0 })))) {
    const places = venues
      .filter((v) => v.city === city)
      .sort((a, b) => a.pricePerPerson - b.pricePerPerson);
    const { groups } = ruleGroup(pool, {
      minGroup: 3,
      maxGroup: 6,
      cheapestVenuePrice: places[0]?.pricePerPerson ?? null,
    });
    for (const { memberIds, reason } of groups) {
      const members = pool.filter((p) => memberIds.includes(p.participantId));
      const slot = sharedSlots(members)[0]!.replace('-', ' ');
      const cap = budgetCap(members);
      const venue = places.filter((v) => v.pricePerPerson <= cap).at(-1)?.name ?? 'Unassigned';
      const id = city.slice(0, 3).toUpperCase() + '-' + memberIds[0]!.slice(-3);
      rows.push({
        id,
        title: slot[0]!.toUpperCase() + slot.slice(1) + ' · ' + city,
        city,
        status: 'Proposed',
        source: 'Proposal',
        detail: reason,
        venue,
        guests: members.map((p) => ({
          profileId: p.participantId.slice(4).toUpperCase(),
          name: p.name,
          interest: p.interestsGoals?.split('\n')[0]?.replace('Ahora: ', '') ?? '',
          offer: p.helpWith?.split('\n')[0]?.replace('Puedo ayudar: ', '') ?? '',
          status: 'Matched',
        })),
        log: [
          pool.length + ' eligible demo profiles in ' + city,
          'Shared slot · ' + slot,
          'Budget cap · €' + cap + ' per person',
          'Suggested venue · ' + venue,
        ],
      });
    }
  }
  return rows;
}
