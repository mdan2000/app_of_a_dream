/**
 * Demo: group U5's "live" dataset (the hackathon kit's people in the four demo cities) with U3's
 * matching logic and print the groups. No database is read or written.
 *
 *   npx tsx scripts/demo-grouping.ts
 *     rule-based grouping, plus the batches Claude would get (no Claude call, free)
 *   LLM_MODE=real npx tsx --env-file=.env.local scripts/demo-grouping.ts
 *     Claude grouping exactly as a round does it: batched ClaudeGrouper, the round's deadline
 *     (uses ANTHROPIC_API_KEY, costs a little)
 *   npx tsx scripts/demo-grouping.ts --two-rounds
 *     fairness plan step 9: two rule-based rounds over the same people (never Claude). Round 1's
 *     groups count as approved meetings (in memory only); prints how many pairs meet again in
 *     round 2, before (no history: the old order) and after (fewest meetings first, met-before
 *     pairs spread), for round-1 meetings already past and for ones still upcoming.
 */
import { readFileSync } from 'node:fs';
import { DEMO_CITIES, type City } from '@/contracts/identity';
import { MODELS } from '@/contracts/llm';
import { buildDataset } from '@/modules/demo-data/dataset';
import { planBatches } from '@/modules/matching/batches';
import { matchingConfig } from '@/modules/matching/config';
import { budgetCap, sharedSlots } from '@/modules/matching/filters';
import {
  priorityOrder,
  repeatPairs,
  summarizeHistory,
  withHistory,
  type MeetingHistory,
} from '@/modules/matching/history';
import { joinBlocker } from '@/lib/meeting-time';
import { earliestSlot, nextSlotDateTime } from '@/modules/matching/slot-time';
import { roundDeadline } from '@/modules/matching/round-service';
import { ruleGroup } from '@/modules/matching/rule-grouper';
import type { Candidate, GroupingContext, Grouping } from '@/modules/matching/types';

const config = matchingConfig();

interface CityRun {
  city: City;
  people: number;
  grouping: Grouping;
  ms: number;
}

async function claudeGrouping(
  city: City,
  people: Candidate[],
  ctx: GroupingContext,
): Promise<Grouping> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('LLM_MODE=real needs ANTHROPIC_API_KEY (put it in .env.local)');
  const { ClaudeGrouper } = await import('@/modules/matching/claude-grouper');
  const { AnthropicLlm, anthropicMessagesClient } = await import('@/lib/llm/anthropic');
  const llm = new AnthropicLlm({
    client: anthropicMessagesClient(apiKey),
    // No database here: print the spend line instead of saving an llm_call row.
    recordCall: async (call) => {
      console.log(`  (${city} spend: ${JSON.stringify(call)})`);
    },
  });
  return new ClaudeGrouper({ llm }).group({
    city,
    candidates: people,
    ctx,
    deadline: roundDeadline(Date.now(), config),
  });
}

function printGroups(run: CityRun, byId: Map<string, Candidate>) {
  const { city, grouping } = run;
  const placed = grouping.groups.reduce((n, g) => n + g.memberIds.length, 0);
  console.log(
    `\n=== ${city}: ${run.people} people → ${grouping.groups.length} groups, ${placed} placed ===`,
  );
  grouping.groups.forEach((g, i) => {
    const members = g.memberIds.map((id) => byId.get(id)!);
    const slot = sharedSlots(members)[0] ?? '-';
    console.log(
      `\nGroup ${i + 1} · ${members.length} people · ${slot} · budget cap ${budgetCap(members)} €`,
    );
    console.log(`  Why: ${g.reason}`);
    for (const m of members) {
      const goals = (m.interestsGoals ?? '').replace(/\s+/g, ' ').slice(0, 70);
      console.log(`  - ${m.name.padEnd(14)} comfort ${m.comfortLevel ?? '-'}  ${goals}…`);
    }
  });
}

/** Friday 2026-12-11 10:00 UTC, the clock the U3 tests use. */
const NOW = new Date('2026-12-11T10:00:00Z');

interface RoundFigures {
  groups: number;
  placed: number;
  pairs: number;
  /** Pairs in one round-2 group who were in one round-1 group. */
  repeats: number;
  /** Pairs in one round-2 Claude batch who met: what Claude would have to keep apart. */
  batchRepeats: number;
}

function roundFigures(people: Candidate[], ctx: GroupingContext, met: ReadonlySet<string>) {
  const { groups } = ruleGroup(people, ctx);
  const ids = groups.map((g) => g.memberIds);
  const batches = planBatches(people, ctx).batches.map((b) =>
    b.members.map((m) => m.participantId),
  );
  return {
    groups: groups.length,
    placed: ids.reduce((n, g) => n + g.length, 0),
    pairs: ids.reduce((n, g) => n + (g.length * (g.length - 1)) / 2, 0),
    repeats: repeatPairs(ids, met),
    batchRepeats: repeatPairs(batches, met),
  } satisfies RoundFigures;
}

/** Round 2 with round 1's meetings still to come: only free times that overlap none of them. */
function stillAvailable(people: Candidate[], round1: string[][]): Candidate[] {
  const byId = new Map(people.map((p) => [p.participantId, p]));
  const busy = new Map<string, string>();
  for (const ids of round1) {
    const { slotDateTime } = earliestSlot(sharedSlots(ids.map((id) => byId.get(id)!)), NOW);
    for (const id of ids) busy.set(id, slotDateTime);
  }
  return people.flatMap((p) => {
    const mine = busy.get(p.participantId);
    if (!mine) return [p];
    const freeSlots = p.freeSlots.filter(
      (slot) => joinBlocker([mine], nextSlotDateTime(slot, NOW), NOW) === null,
    );
    return freeSlots.length > 0 ? [{ ...p, freeSlots }] : [];
  });
}

function twoRounds(people: Candidate[], venuePrices: Map<City, number[]>) {
  console.log('Two rule-based rounds per city (no Claude call); round 1 = approved meetings.');
  const totals = new Map<string, RoundFigures>();
  const add = (key: string, f: RoundFigures) => {
    const t = totals.get(key) ?? { groups: 0, placed: 0, pairs: 0, repeats: 0, batchRepeats: 0 };
    totals.set(key, {
      groups: t.groups + f.groups,
      placed: t.placed + f.placed,
      pairs: t.pairs + f.pairs,
      repeats: t.repeats + f.repeats,
      batchRepeats: t.batchRepeats + f.batchRepeats,
    });
  };
  const line = (label: string, f: RoundFigures) =>
    `  ${label.padEnd(26)} groups ${String(f.groups).padStart(2)} · placed ${String(f.placed).padStart(3)}` +
    ` · pairs ${String(f.pairs).padStart(4)} · repeated pairs ${String(f.repeats).padStart(4)}` +
    ` · met-before pairs in one batch ${String(f.batchRepeats).padStart(4)}`;
  for (const city of DEMO_CITIES as readonly City[]) {
    const inCity = people.filter((p) => p.city === city);
    const prices = venuePrices.get(city) ?? [];
    const ctx: GroupingContext = {
      minGroup: config.minGroup,
      maxGroup: config.maxGroup,
      cheapestVenuePrice: prices.length > 0 ? Math.min(...prices) : null,
    };
    const round1 = ruleGroup(inCity, ctx).groups.map((g) => g.memberIds);
    const history: MeetingHistory = summarizeHistory(
      round1.map((attendeeIds) => ({ attendeeIds, approvedAt: NOW.toISOString() })),
    );
    console.log(`\n=== ${city}: ${inCity.length} people, round 1 → ${round1.length} meetings ===`);
    for (const [when, pool] of [
      ['past', inCity],
      ['upcoming', stillAvailable(inCity, round1)],
    ] as const) {
      // Before: the old order, no history. After: fairness plan steps 2, 3 and 5.
      const before = roundFigures(pool, ctx, history.metBefore);
      const ranked = priorityOrder(withHistory(pool, history, () => NOW.toISOString()));
      const after = roundFigures(
        ranked,
        { ...ctx, metBefore: history.metBefore },
        history.metBefore,
      );
      console.log(line(`round 2 (${when}) before`, before));
      console.log(line(`round 2 (${when}) after`, after));
      add(`${when} before`, before);
      add(`${when} after`, after);
    }
  }
  console.log('\n=== All cities, round 2 ===');
  for (const [key, f] of totals) console.log(line(key, f));
}

async function main() {
  const rows = JSON.parse(
    readFileSync('kit_hackathon_networking/json/respuestas.json', 'utf8'),
  ) as Array<Record<string, unknown>>;
  const data = buildDataset('live', rows);
  const people: Candidate[] = data.people.map((p) => ({
    participantId: p.participantId,
    name: p.name,
    city: p.city,
    interestsGoals: p.interestsGoals,
    helpWith: p.helpWith,
    comfortLevel: p.comfortLevel,
    preferredGroupSize: p.preferredGroupSize,
    freeSlots: p.freeSlots,
    budgetMax: p.budgetMax ?? 0,
  }));
  const byId = new Map(people.map((p) => [p.participantId, p]));
  if (process.argv.includes('--two-rounds')) {
    const prices = new Map<City, number[]>();
    for (const v of data.venues)
      prices.set(v.city, [...(prices.get(v.city) ?? []), v.pricePerPerson]);
    twoRounds(people, prices);
    return;
  }
  const real = process.env.LLM_MODE === 'real';
  console.log(
    real
      ? `Claude ${MODELS.grouping}, batched, round deadline ${roundDeadline(0, config)} ms`
      : 'Rule-based grouping (set LLM_MODE=real to ask Claude)',
  );

  const runs: CityRun[] = [];
  for (const city of DEMO_CITIES as readonly City[]) {
    const inCity = people.filter((p) => p.city === city);
    const prices = data.venues.filter((v) => v.city === city).map((v) => v.pricePerPerson);
    const ctx: GroupingContext = {
      minGroup: config.minGroup,
      maxGroup: config.maxGroup,
      cheapestVenuePrice: prices.length > 0 ? Math.min(...prices) : null,
    };
    const started = Date.now();
    const grouping: Grouping = real
      ? await claudeGrouping(city, inCity, ctx)
      : {
          groups: ruleGroup(inCity, ctx).groups,
          usedFallback: false,
          batches: planBatches(inCity, ctx).batches.length,
          fallbackBatches: 0,
        };
    const run = { city, people: inCity.length, grouping, ms: Date.now() - started };
    runs.push(run);
    printGroups(run, byId);
  }

  console.log('\n=== Summary per city ===');
  for (const { city, people: count, grouping, ms } of runs) {
    const placed = grouping.groups.reduce((n, g) => n + g.memberIds.length, 0);
    console.log(
      `${city.padEnd(10)} people ${String(count).padStart(3)} · batches ${grouping.batches}` +
        ` · fell back ${grouping.fallbackBatches} · ${ms} ms` +
        ` · groups ${grouping.groups.length} · placed ${placed}`,
    );
  }
  const placedTotal = runs.reduce(
    (n, r) => n + r.grouping.groups.reduce((m, g) => m + g.memberIds.length, 0),
    0,
  );
  console.log(
    `Total placed: ${placedTotal} of ${people.length} (${((placedTotal / people.length) * 100).toFixed(1)}%)`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
