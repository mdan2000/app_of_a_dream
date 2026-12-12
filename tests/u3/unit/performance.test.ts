import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_CITIES } from '@/contracts/identity';
import { resetBus, subscribe } from '@/lib/events';
import { FakeLlm } from '@/lib/llm/fake';
import { setLogSink } from '@/lib/log';
import { IdentityService } from '@/modules/identity/service';
import { ClaudeGrouper } from '@/modules/matching/claude-grouper';
import { matchingConfig } from '@/modules/matching/config';
import { RoundService } from '@/modules/matching/round-service';
import type { LlmPort } from '@/contracts/llm';
import { memoryMatchingWorld } from '../fakes/memory-matching-world';
import { FRIDAY } from '../factories';
import { sentData, slotGroupingClaude } from '../fake-claude';
import { kitPool } from '../kit-pool';

/** The kit pool in the in-memory world, with a 0 EUR and a 15 EUR venue in every city. */
async function kitWorld(llm: LlmPort) {
  const world = memoryMatchingWorld();
  for (const city of DEMO_CITIES) {
    await world.addVenue({
      city,
      name: `${city} free`,
      address: 'a',
      hostName: 'h',
      pricePerPerson: 0,
    });
    await world.addVenue({
      city,
      name: `${city} café`,
      address: 'b',
      hostName: 'h',
      pricePerPerson: 15,
    });
  }
  for (const person of kitPool()) await world.addParticipant(person);
  // Stands in for U4: every formed group gets its ticket (else C3 recovery re-pools it).
  subscribe('group.formed', (p) => world.createTicket(p.groupId));
  const identity = new IdentityService({
    repo: world.identityRepo,
    status: { getStatus: async () => ({ state: 'waiting' }) },
  });
  const rounds = new RoundService({
    store: world.store,
    identity,
    venues: world.venues,
    grouper: new ClaudeGrouper({ llm }),
    config: matchingConfig(),
    now: () => FRIDAY,
  });
  return { world, rounds };
}

describe('NFR1 / AC4.2.6 / AC4.4.2 on a kit-shaped pool', () => {
  beforeEach(() => {
    resetBus();
    setLogSink(() => {});
  });

  it('loads the 114 people of the four demo cities', () => {
    const pool = kitPool();
    expect(pool).toHaveLength(114);
    const perCity = Object.fromEntries(
      DEMO_CITIES.map((c) => [c, pool.filter((p) => p.city === c).length]),
    );
    expect(perCity).toEqual({ Madrid: 48, Barcelona: 28, Valencia: 22, Sevilla: 16 });
  });

  it('a round over all 114 people finishes in under 60 s with a 2 s Claude call per city', async () => {
    const llm = slotGroupingClaude(2_000);
    const { rounds } = await kitWorld(llm);
    const started = performance.now();
    const results = await Promise.all(DEMO_CITIES.map((city) => rounds.runRound(city, 'manual')));
    const ms = performance.now() - started;
    console.info(
      `[U3 NFR1] 114 people, 4 city rounds, 2 s fake Claude per call: ${Math.round(ms)} ms`,
    );
    expect(ms).toBeLessThan(60_000);
    // One call per batch of at most 20 people (plan step 1), at least one per city.
    expect(llm.calls.length).toBeGreaterThanOrEqual(4);
    expect(llm.calls.every((c) => sentData(c).candidates.length <= 20)).toBe(true);
    expect(results.every((r) => r !== null && !r.report.usedFallback)).toBe(true);
    expect(results.every((r) => r!.report.fallbackBatches === 0)).toBe(true);
    expect(results.reduce((n, r) => n + r!.report.eligible, 0)).toBe(114);
  });

  it('places at least 95% of eligible people after the fallback (AC4.4.2)', async () => {
    // FakeLlm's default answer is unusable, so this measures the rule-based fallback.
    const { world, rounds } = await kitWorld(new FakeLlm());
    for (const city of DEMO_CITIES) await rounds.runRound(city, 'auto');
    const rows = await rounds.coverage();
    const eligible = rows.reduce((n, r) => n + r.eligible, 0);
    const placed = rows.reduce((n, r) => n + r.placed, 0);
    console.info(
      `[U3 AC4.4.2] placed ${placed} of ${eligible} (${((placed / eligible) * 100).toFixed(1)}%)`,
    );
    expect(eligible).toBe(114);
    expect(placed / eligible).toBeGreaterThanOrEqual(0.95);
    expect(rows.every((r) => r.lastRound?.usedFallback)).toBe(true);

    // Then the 2 retries and the +1 fallback (FR6.4): 3 more rounds per city.
    for (let i = 0; i < 3; i += 1) {
      for (const city of DEMO_CITIES) await rounds.runRound(city, 'auto');
    }
    let grouped = 0;
    for (const city of DEMO_CITIES) grouped += (await world.store.groupedIds(city, FRIDAY)).size;
    console.info(`[U3 AC4.4.2] after the +1 fallback: ${grouped} of 114 in a group`);
    expect(grouped).toBeGreaterThanOrEqual(placed);
    expect(grouped / 114).toBeGreaterThanOrEqual(0.95);
    // Whoever is still in no group went through the +1 fallback and is told "Not this round".
    // (Fairness plan step 7: people already in a meeting may still wait for another one.)
    const after = await rounds.coverage();
    const inGroup = new Set<string>();
    for (const city of DEMO_CITIES) {
      for (const id of await world.store.groupedIds(city, FRIDAY)) inGroup.add(id);
    }
    const out = after.flatMap((r) => r.notPlaced).filter((p) => !inGroup.has(p.participantId));
    expect(out.every((p) => p.status === 'not_this_round')).toBe(true);
  });
});
