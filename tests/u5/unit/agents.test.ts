import { describe, expect, it, vi } from 'vitest';
import rows from '../../../kit_hackathon_networking/json/respuestas.json';
import { buildAgents, shareAgent } from '@/modules/demo-data/agents';
import { buildDataset } from '@/modules/demo-data/dataset';
import {
  evaluateEvent,
  simulateNegotiation,
  type EventProposal,
} from '@/modules/demo-data/evaluation';

const live = buildAgents('live', rows);
const recorded = buildAgents('recorded', rows);
const laura = recorded.find((agent) => agent.participantId === 'founder-laura')!;
const james = recorded.find((agent) => agent.participantId === 'founder-james')!;
const sofia = recorded.find((agent) => agent.participantId === 'founder-sofia')!;

const alexSession: EventProposal = {
  city: 'Madrid',
  slot: 'weekday-evening',
  pricePerPerson: 5,
  format: 'workshop',
  topic: 'fundraising',
  attendees: [
    { interests: ['fundraising'], contributions: ['automation', 'product'] },
    { interests: ['portfolio'], contributions: ['career'] },
  ],
};

describe('U5 agent memory', () => {
  it('joins all memories to stable dataset IDs without adding them to persisted profiles', () => {
    expect(live).toHaveLength(114);
    expect(recorded).toHaveLength(120);
    expect(recorded.slice(0, 114)).toEqual(live);
    expect(buildAgents('recorded', [...rows].reverse())).toEqual(recorded);
    const { people } = buildDataset('recorded', rows);
    expect(recorded.map((agent) => agent.participantId)).toEqual(
      people.map((p) => p.participantId),
    );
    expect(new Set(recorded.map((agent) => agent.participantId)).size).toBe(120);
    expect(people.every((profile) => !('memory' in profile))).toBe(true);
    expect(recorded.slice(114).map((agent) => agent.participantId)).toEqual([
      'founder-laura',
      'founder-james',
      'founder-marta',
      'founder-diego',
      'founder-sofia',
      'founder-lucas',
    ]);
    for (const agent of recorded.slice(114)) {
      expect(agent.memory).toMatchObject({
        source: 'fiction',
        recent: expect.any(String),
        social: expect.any(String),
        concern: expect.any(String),
        request: expect.any(String),
        contribution: expect.any(String),
      });
      expect(agent.limits.city).toBe('Madrid');
    }
  });

  it('keeps individual survey wording and provenance, and leaves unanswered fields unknown', () => {
    for (const agent of live) {
      const row = rows.find((row) => 'kit-' + row.id.toLowerCase() === agent.participantId)!;
      expect(agent.memory).toMatchObject({
        source: 'survey',
        career: row.trayectoria.trim(),
        situation: row.p02_situacion_detalle.trim(),
        recent: row.cambios_recientes.trim(),
        social: row.p04_con_quien_te_has_conectado.trim() || null,
        aspirations: row.p10_objetivos.trim(),
        concern: row.p09_reto_profesional.trim(),
        networkFriction: row.p12_mayor_frustracion.trim(),
        pastAttempts: row.p13_que_has_probado.trim() || null,
        idealIntroduction: row.p17_herramienta_ideal.trim() || null,
        request: row.p11_conexiones_que_buscas.trim(),
        contribution: row.p22_puede_ayudar.trim(),
        mentoringTopic: row.p22_tema_mentoria.trim(),
        responsePreference: row.p25_que_te_hace_contestar.trim(),
      });
      expect(agent.preferences.source).toBe('survey-heuristic');
      expect(agent.preferences.seeks.length).toBeGreaterThan(0);
      expect(agent.preferences.offers.length).toBeGreaterThan(0);
    }
    const [agent] = buildAgents('live', [{ id: 'R999', ciudad: 'Madrid' }]);
    expect(agent?.memory).toMatchObject({ situation: null, request: null, contribution: null });
    expect(agent?.preferences).toMatchObject({ seeks: [], offers: [] });
  });

  it('joins the in-scope answer even when an excluded city has the same ID', () => {
    const local = { id: 'R999', ciudad: 'Madrid', p02_situacion_detalle: 'respuesta de Madrid' };
    const excluded = { ...local, ciudad: 'Bilbao', p02_situacion_detalle: 'otra respuesta' };
    expect(buildAgents('live', [local, excluded])[0]?.memory.situation).toBe('respuesta de Madrid');
  });

  it('keeps survey and proposal canaries out of the public projection, including adjustments', () => {
    const privateText = 'PRIVATE-SURVEY-9f4f';
    const privateProposal = 'PRIVATE-PROPOSAL-2301';
    const [agent] = buildAgents('live', [
      {
        id: 'R999',
        ciudad: 'Madrid',
        p02_situacion_detalle: privateText,
        p12_mayor_frustracion: privateText,
        p22_tema_mentoria: privateText,
      },
    ]);
    expect(agent?.memory.situation).toBe(privateText);
    expect(shareAgent(agent!)).toEqual({ participantId: 'kit-r999', city: 'Madrid' });
    const extraFields = {
      ...alexSession,
      notes: privateProposal,
      attendees: alexSession.attendees.map((person) => ({ ...person, name: privateProposal })),
    };
    const trace = simulateNegotiation(agent!, alexSession, extraFields);
    expect(trace.adjustment?.proposal?.attendees).toEqual(alexSession.attendees);
    const serialized = JSON.stringify(trace);
    expect(serialized).not.toContain(privateText);
    expect(serialized).not.toContain(privateProposal);
    expect(serialized).not.toContain('memory');
    expect(serialized).not.toContain('maxPrice');
    const invalid = simulateNegotiation(agent!, {
      ...alexSession,
      topic: privateProposal as EventProposal['topic'],
    });
    expect(invalid.proposal).toBeNull();
    expect(invalid.evaluation.reasons[0]?.code).toBe('invalid-proposal');
    expect(JSON.stringify(invalid)).not.toContain(privateProposal);
  });
});

describe('U5 per-person event evaluation', () => {
  it('uses the kit answers to distinguish two people in the same city and slots', () => {
    const r004 = live.find((agent) => agent.participantId === 'kit-r004')!;
    const r022 = live.find((agent) => agent.participantId === 'kit-r022')!;
    expect(r004.limits.slots).toEqual(r022.limits.slots);
    const event: EventProposal = {
      ...alexSession,
      slot: 'weekday-morning',
      pricePerPerson: 0,
      topic: 'interviews',
      attendees: [
        { contributions: ['interviews'], interests: ['portfolio'] },
        { contributions: ['career'], interests: ['portfolio'] },
      ],
    };
    expect(evaluateEvent(r004, event).decision).toBe('candidate');
    expect(evaluateEvent(r022, event).reasons.map((item) => item.code)).toEqual([
      'no-relevant-contribution',
      'no-relevant-interest',
    ]);
  });

  it('decides differently with identical logistics and checks reciprocity both ways', () => {
    expect(laura.limits.slots).toEqual(james.limits.slots);
    expect(laura.limits.maxPrice).toBe(james.limits.maxPrice);
    expect(evaluateEvent(laura, alexSession).decision).toBe('candidate');
    expect(evaluateEvent(sofia, alexSession).decision).toBe('candidate');
    expect(evaluateEvent(james, alexSession)).toMatchObject({
      decision: 'reject',
      reasons: [{ code: 'no-relevant-contribution' }],
    });
    expect(
      evaluateEvent(laura, {
        ...alexSession,
        attendees: alexSession.attendees.map((person) => ({ ...person, interests: [] })),
      }),
    ).toMatchObject({ decision: 'reject', reasons: [{ code: 'no-relevant-interest' }] });
  });

  it('enforces city, slot, price and format limits and applies soft group and format preferences', () => {
    expect(
      evaluateEvent(james, {
        ...alexSession,
        city: 'Valencia',
        slot: 'weekend-morning',
        pricePerPerson: 31,
        format: 'pitch',
      }).reasons.map((item) => item.code),
    ).toEqual(['city', 'slot', 'price', 'format']);
    const larger = { ...alexSession, attendees: Array(4).fill(alexSession.attendees).flat() };
    expect(evaluateEvent(sofia, larger).decision).toBe('candidate');
    expect(evaluateEvent(sofia, { ...larger, format: 'roundtable' }).reasons).toMatchObject([
      { code: 'group-size' },
    ]);
    expect(evaluateEvent(sofia, { ...alexSession, format: 'networking' }).reasons).toMatchObject([
      { code: 'guided-format' },
    ]);
  });

  it.each([-1, Infinity, NaN])('rejects invalid prices (%s) and missing participants', (price) => {
    expect(evaluateEvent(laura, { ...alexSession, pricePerPerson: price }).decision).toBe('reject');
    expect(evaluateEvent(laura, { ...alexSession, attendees: [] }).decision).toBe('reject');
  });

  it('evaluates a single full alternative and leaves approval pending for every outcome', () => {
    const unavailable = { ...alexSession, slot: 'weekend-morning' as const };
    const accepted = simulateNegotiation(laura, alexSession, unavailable);
    expect(accepted).toMatchObject({
      outcome: 'candidate',
      adjustment: null,
      humanApproval: 'pending',
    });

    const rejected = simulateNegotiation(laura, unavailable, {
      ...alexSession,
      pricePerPerson: 31,
    });
    expect(rejected).toMatchObject({
      outcome: 'reject',
      adjustment: { evaluation: { decision: 'reject', reasons: [{ code: 'price' }] } },
      humanApproval: 'pending',
    });

    const adjusted = simulateNegotiation(laura, unavailable, alexSession);
    expect(adjusted).toEqual(simulateNegotiation(laura, unavailable, alexSession));
    expect(adjusted).toMatchObject({
      outcome: 'counterproposal',
      evaluation: { reasons: [{ code: 'slot' }] },
      adjustment: {
        proposal: { ...alexSession, groupSize: 3 },
        evaluation: { decision: 'candidate' },
      },
      humanApproval: 'pending',
    });
  });

  it('runs all evaluations with transport unavailable and does not mutate its inputs', () => {
    const fetch = vi.fn(() => {
      throw new Error('External call');
    });
    vi.stubGlobal('fetch', fetch);
    try {
      const before = JSON.stringify({ recorded, alexSession });
      const traces = recorded.map((agent) => simulateNegotiation(agent, alexSession));
      expect(traces).toHaveLength(120);
      expect(traces.every((trace) => trace.humanApproval === 'pending')).toBe(true);
      expect(JSON.stringify({ recorded, alexSession })).toBe(before);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
