import { describe, it, expect } from 'vitest';
import rows from '../../../kit_hackathon_networking/json/respuestas.json';
import { SLOTS, DEMO_CITIES } from '@/contracts/identity';
import { buildDataset } from '@/modules/demo-data/dataset';

describe('U5 demo data', () => {
  it('replays the kit in stable order with all 24 city/slot combinations', () => {
    const data = buildDataset('live', rows);
    expect(buildDataset('live', [...rows].reverse())).toEqual(data);
    expect(data.report.coverage.map((r) => r.people)).toEqual([48, 28, 22, 16]);
    expect(Object.values(data.report.excluded).reduce((a, b) => a + b, 0)).toBe(86);
    for (const row of data.report.coverage)
      for (const slot of SLOTS) expect(row[slot]).toBeGreaterThanOrEqual(2);
    for (const city of DEMO_CITIES)
      expect(data.venues.filter((v) => v.city === city).map((v) => v.pricePerPerson)).toEqual([
        0, 5, 10, 20,
      ]);
    expect(data.people.find((p) => p.participantId === 'kit-r001')).toMatchObject({
      budgetMax: 0,
      preferredGroupSize: 'medium',
      freeSlots: expect.any(Array),
      interestsGoals: expect.stringContaining('Arquitecta'),
    });
    expect(data.people.find((p) => p.participantId === 'kit-r001')?.freeSlots).toHaveLength(2);
    expect(data.report.defaults).toEqual({});
  });
  it('adds six Madrid peers but leaves Alex for onboarding', () => {
    const { people } = buildDataset('recorded', rows);
    expect(people).toHaveLength(120);
    expect(people.some((p) => p.name === 'Alex')).toBe(false);
    for (const p of people.slice(114))
      expect(p).toMatchObject({
        city: 'Madrid',
        budgetMax: 30,
        freeSlots: ['weekday-evening'],
        isSimulated: true,
      });
  });
  it('reports invalid answers without dropping a participant', () => {
    const row = {
      id: 'R999',
      ciudad: 'Madrid',
      p18_pagaria: '???',
      p16_horas_mes_networking: -1,
      p15_comodidad_networking: 9,
    };
    const data = buildDataset('live', [row]);
    expect(data.people[0]).toMatchObject({
      budgetMax: 0,
      comfortLevel: 3,
      freeSlots: ['weekday-morning'],
    });
    expect(data.report.defaults).toMatchObject({
      budget: 1,
      hours: 1,
      comfort: 1,
      name: 1,
      helpWith: 1,
      interestsGoals: 1,
    });
    expect(() => buildDataset('live', [row, row])).toThrow('Duplicate');
  });
});
