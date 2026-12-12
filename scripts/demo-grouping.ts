/**
 * Demo: group U5's "live" dataset (the hackathon kit's people in the four demo cities) with U3's
 * matching logic and print the groups. No database is read or written.
 *
 *   npx tsx scripts/demo-grouping.ts
 *     rule-based grouping, plus the batches Claude would get (no Claude call, free)
 *   LLM_MODE=real npx tsx --env-file=.env.local scripts/demo-grouping.ts
 *     Claude grouping exactly as a round does it: batched ClaudeGrouper, the round's deadline
 *     (uses ANTHROPIC_API_KEY, costs a little)
 */
import { readFileSync } from 'node:fs';
import { DEMO_CITIES, type City } from '@/contracts/identity';
import { MODELS } from '@/contracts/llm';
import { buildDataset } from '@/modules/demo-data/dataset';
import { planBatches } from '@/modules/matching/batches';
import { matchingConfig } from '@/modules/matching/config';
import { budgetCap, sharedSlots } from '@/modules/matching/filters';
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
