/**
 * A pool shaped like the hackathon kit (US4.5 AC4.5.2 mapping table), read from
 * kit_hackathon_networking/json/respuestas.json: the 114 people in the four demo cities.
 */
import { readFileSync } from 'node:fs';
import {
  DEMO_CITIES,
  type City,
  type Participant,
  type PreferredGroupSize,
  type Slot,
} from '@/contracts/identity';

interface KitRow {
  id: string;
  nombre_ficticio: string;
  ciudad: string;
  p10_objetivos: string;
  p11_conexiones_que_buscas: string;
  p15_comodidad_networking: number;
  p16_horas_mes_networking: number;
  p18_pagaria: string;
  p22_puede_ayudar: string;
  p22_tema_mentoria: string;
}

const BUDGET: Record<string, number> = {
  No: 0,
  'Solo si lo paga mi empresa': 0,
  'Sí, hasta 10 €/mes': 10,
  'Sí, entre 10 y 30 €/mes': 20,
  'Sí, más de 30 €/mes': 35,
};

/** The fixed slot order; even ids start at weekday evening, odd ids at weekend morning. */
const SLOT_ORDER: Slot[] = [
  'weekday-evening',
  'weekend-morning',
  'weekday-afternoon',
  'weekend-afternoon',
  'weekday-morning',
  'weekend-evening',
];

function slotsFor(id: number, hours: number): Slot[] {
  const count = hours <= 2 ? 1 : hours <= 6 ? 2 : 3;
  const start = id % 2 === 0 ? 0 : 1;
  return Array.from({ length: count }, (_, i) => SLOT_ORDER[(start + i) % SLOT_ORDER.length]!);
}

function groupSize(comfort: number): PreferredGroupSize {
  return comfort <= 2 ? 'small' : comfort === 3 ? 'medium' : 'large';
}

export type KitPerson = Partial<Participant> & { name: string; email: string; city: City };

export function kitPool(): KitPerson[] {
  const rows = JSON.parse(
    readFileSync('kit_hackathon_networking/json/respuestas.json', 'utf8'),
  ) as KitRow[];
  return rows
    .filter((r) => (DEMO_CITIES as readonly string[]).includes(r.ciudad))
    .map((r) => {
      const id = Number(r.id.replace(/\D/g, ''));
      const comfort = Number.isInteger(r.p15_comodidad_networking) ? r.p15_comodidad_networking : 3;
      return {
        name: r.nombre_ficticio,
        email: `${r.id.toLowerCase()}@kit.example`,
        city: r.ciudad as City,
        interestsGoals: [
          r.p10_objetivos,
          r.p11_conexiones_que_buscas,
          r.p22_puede_ayudar,
          r.p22_tema_mentoria,
        ]
          .filter(Boolean)
          .join(' ')
          .slice(0, 2000),
        comfortLevel: comfort,
        preferredGroupSize: groupSize(comfort),
        freeSlots: slotsFor(id, Number(r.p16_horas_mes_networking) || 0),
        budgetMax: BUDGET[r.p18_pagaria] ?? 0,
        profileStatus: 'complete',
        isSimulated: true,
        datasetTag: 'kit-shaped',
      };
    });
}
