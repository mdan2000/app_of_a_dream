import {
  DEMO_CITIES,
  SLOTS,
  type Participant,
  type Slot,
  type City,
} from '../../contracts/identity';
import { cityVenues, founders } from './catalogue';

type Row = Record<string, unknown>;
export type Dataset = 'live' | 'recorded';
// Demo people are always looking for meetings (no break: fairness plan step 8).
type Profile = Omit<Participant, 'createdAt' | 'pausedAt'> & { city: City };
const prices = new Map([
  ['No', 0],
  ['Solo si lo paga mi empresa', 0],
  ['Sí, hasta 10 €/mes', 10],
  ['Sí, entre 10 y 30 €/mes', 20],
  ['Sí, más de 30 €/mes', 35],
]);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

// Keep the survey's wording. A preferred introduction is not a personality diagnosis.
function sections(fields: [string, unknown][]) {
  return fields
    .flatMap(([label, value]) => {
      const answer = text(value);
      return answer ? [label + ': ' + answer] : [];
    })
    .join('\n');
}

export function buildDataset(dataset: Dataset, rows: Row[]) {
  const defaults: Record<string, number> = {};
  function fallback<T>(key: string, value: T) {
    defaults[key] = (defaults[key] ?? 0) + 1;
    return value;
  }
  const people: Profile[] = [];
  const excluded: Record<string, number> = {};
  const kit = new Map<City, Row[]>(DEMO_CITIES.map((city) => [city, []]));
  for (const row of rows) {
    const city = text(row.ciudad);
    if (!city) throw new Error('Missing city for ' + row.id);
    const bucket = kit.get(city as City);
    if (bucket) bucket.push(row);
    else excluded[city] = (excluded[city] ?? 0) + 1;
  }
  function identity(participantId: string, name: string, city: City) {
    return {
      participantId,
      name,
      city,
      email: participantId + '@example.invalid',
      isSimulated: true,
      datasetTag: dataset,
      profileSource: 'import',
      profileStatus: 'complete',
      invitationChannel: 'app',
    } as const;
  }
  for (const [city, entries] of kit) {
    // Deal slots cyclically per city. The number of assignments per slot differs by at most one.
    let cursor = 0;
    for (const row of entries.sort((a, b) => text(a.id).localeCompare(text(b.id)))) {
      const id = text(row.id);
      if (!/^R\d+$/.test(id)) throw new Error('Invalid kit ID: ' + id);
      const hours = row.p16_horas_mes_networking;
      const count =
        typeof hours === 'number' && Number.isInteger(hours) && hours >= 0
          ? hours <= 2
            ? 1
            : hours <= 6
              ? 2
              : 3
          : fallback('hours', 1);
      const comfort = row.p15_comodidad_networking;
      const comfortLevel =
        typeof comfort === 'number' && Number.isInteger(comfort) && comfort >= 1 && comfort <= 5
          ? comfort
          : fallback('comfort', 3);
      const interestsGoals = sections([
        ['Ahora', [row.rol_actual, row.sector].map(text).filter(Boolean).join(' · ')],
        ['Reto actual', row.p09_reto_profesional],
        ['Busco', row.p11_conexiones_que_buscas],
        ['Objetivos', row.p10_objetivos],
        ['Qué me hace responder', row.p25_que_te_hace_contestar],
        ['Trayectoria', row.trayectoria],
        ['Cambios recientes', row.cambios_recientes],
      ]);
      const helpWith = sections([
        ['Puedo ayudar', row.p22_puede_ayudar],
        ['Mentoría', row.p22_tema_mentoria],
      ]);
      people.push({
        ...identity(
          'kit-' + id.toLowerCase(),
          text(row.nombre_ficticio) || fallback('name', id),
          city,
        ),
        interestsGoals: (
          interestsGoals || fallback('interestsGoals', 'Conocer profesionales')
        ).slice(0, 2000),
        helpWith: (helpWith || fallback('helpWith', 'Compartir experiencias')).slice(0, 1000),
        comfortLevel,
        preferredGroupSize: comfortLevel <= 2 ? 'small' : comfortLevel === 3 ? 'medium' : 'large',
        budgetMax: prices.get(text(row.p18_pagaria)) ?? fallback('budget', 0),
        freeSlots: Array.from({ length: count }, () => SLOTS[cursor++ % SLOTS.length]!),
      });
    }
  }
  const original = people.length;
  if (new Set(people.map((p) => p.participantId)).size !== original)
    throw new Error('Duplicate kit ID');
  if (dataset === 'recorded') {
    for (const { name, interestsGoals, helpWith, comfortLevel, preferredGroupSize } of founders) {
      people.push({
        ...identity(
          'founder-' + name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(),
          name,
          'Madrid',
        ),
        interestsGoals,
        helpWith,
        comfortLevel,
        preferredGroupSize,
        budgetMax: 30,
        freeSlots: ['weekday-evening'],
      });
    }
  }
  const venues = DEMO_CITIES.flatMap(cityVenues);
  const coverage = DEMO_CITIES.map((city) => {
    const local = people.filter((p) => p.city === city);
    const counts = Object.fromEntries(
      SLOTS.map((slot) => [slot, local.filter((p) => p.freeSlots.includes(slot)).length]),
    ) as Record<Slot, number>;
    return { city, people: local.length, ...counts };
  });
  return {
    people,
    venues,
    report: { dataset, original, extra: people.length - original, excluded, defaults, coverage },
  };
}
export type DemoData = ReturnType<typeof buildDataset>;
