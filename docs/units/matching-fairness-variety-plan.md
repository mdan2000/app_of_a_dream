# Matching: new faces each time, priority for people with fewer meetings — Plan

**Seen live (2026-12-12):** the same people keep landing in groups together across rounds.

**Likely cause in the code:**

- Batching by slot is deterministic: same buckets, same order.
- The rule-based grouper is deterministic too.
- Claude isn't told who already met.

So each round over the same pool rebuilds the same groups.

**Answers:**

- **Repeats:** soft preference only. Prefer new combinations, with no hard rule and nobody left out because of it.
- **Priority:** people with the fewest meetings go first, newcomers with 0 at the very front. Ties go to whoever has waited longest.
- **What counts as a meeting:** an approved meeting the person was invited to and didn't decline, past or upcoming. "Met before" uses the same definition.

**Method:** TDD, with `FakeLlm`. The 80% floor stays unchanged. Grouping stays on `claude-opus-5-5`.

## Steps

- [x] **1. Meeting history (store).** Before grouping, a round loads for its candidates:
  - `meetingCount` per person: approved meetings invited to and not declined, past and upcoming,
  - `waitingSince`: when they last entered the pool, or their `createdAt`,
  - `metBefore`: pairs of candidates who were together in an approved meeting where neither declined.

  It's one query per round, through the matching store interface (memory and Prisma). No new tables. Tests come first in the shared round suite.

- [x] **2. Priority order.** Sort candidates by `meetingCount` ascending, then `waitingSince` ascending, before batching and before the rule grouper. That way:
  - batches are filled from the front,
  - when a batch is cut or someone can't fit, it's the people with more meetings who wait,
  - the +1 fallback considers the people with fewer meetings first.

  Claude also gets `meetingCount` per candidate as data, and the system prompt asks it to make sure people with 0-1 meetings are placed. Tests: newcomers are never the ones left out when someone has to wait.

- [x] **3. Variety in batching.** Batching stays grouped by shared slot (FR6.2). Within a slot bucket, it splits so that people who met before are spread across different batches, using a greedy assignment that minimises met-before pairs inside each batch. With equal scores it still prefers the priority order. Tests: two equal pools where everyone met before get different batches.
- [x] **4. Claude sees who already met.**
  - The request data gains `metBefore: [["c1","c4"], …]`, using aliases only.
  - The system prompt: "Prefer people who have not met before. Avoid putting a pair from metBefore in the same group when another good option exists. Never leave someone out just to avoid a repeat."
  - Validation does not reject repeats, since it's a soft preference.

  Tests: the prompt and data contain the pairs, and no names or ids leak.

- [x] **5. Rule-based grouper avoids repeats too.** When it chunks a bucket, it uses the same greedy spread as step 3 before cutting into groups, so a fallback round also mixes people. Tests come first.
- [x] **6. Visible to the approver.**
  - The S7 ticket gets a small "New faces: N of M pairs never met", or "Everyone is new to each other".
  - The round's coverage report gains `repeatPairs` (a count).

  It's computed when the ticket is shown, so there's no new column. EN and ES text, plus a DOM test.

- [x] **7. Available until 3 meetings.** (Added 2026-12-12 at the person's request; the coordinator's "step 8".) Today a person with any meeting counts as taken. From now on, a person stays available in their city while they have fewer than 3 upcoming meetings (pending groups, plus approved upcoming meetings they haven't declined: the existing max-3 rule) and at least one free time that doesn't overlap them (the existing 2-hour rule). That applies everywhere:
  - the S7 / coverage "waiting" count,
  - the automatic-round threshold (triggers),
  - normal grouping (already so since the max-3 work),
  - the +1 fallback: they can join a pending group they're not in, only at a time that doesn't overlap their meetings,
  - retries: a round that doesn't place them counts as a missed round.

  The step 2 priority still applies. Tests come first, in the shared suites.

- [x] **8. "Looking for meetings / Taking a break" switch.** (Added 2026-12-12 at the person's request; the coordinator's "step 9".)
  - Additive migration: `participant.paused_at` (timestamp, nullable; null means looking). The SQL is made with `prisma migrate diff` from the HEAD schema, then `prisma generate`.
  - S5 gets a switch with EN and ES text, "Looking for new meetings" (the default) or "Taking a break — don't invite me to new meetings", with a data-testid. It's saved through a participant-only, same-origin `PATCH /api/me/availability {paused: boolean}`: the id comes from the session, and the body is checked with zod.
  - While someone is paused, every new round leaves them out (eligibility, waiting counts, threshold, +1). Their pending groups and approved meetings stay as they are, and they can still respond or cancel. Switching back makes them available right away.
  - Agents (MCP / agent gateway) and the chat can't change it. Only the person can, on S5.
  - The S7 city row shows "N on a break" (EN and ES).
  - Tests come first: service, route auth and DOM.
- [x] **9. Checks.** (Local checks and the demo run are done; integration tests and e2e run in CI.)
  - Run locally: unit and DOM tests, lint, format, typecheck and build.
  - Run the demo script `scripts/demo-grouping.ts` twice on the U5 live dataset with fake history, where round 1's groups count as approved meetings. Report how many pairs repeat in round 2, before and after the change.
  - CI runs the integration tests and e2e.

## Assumptions

- "Met before" only counts approved meetings where neither person declined. Pending groups that were never approved don't count.
- Priority changes who waits when not everyone can be placed. It never stops someone from being placed when there's room (FR6.4 still applies).
- No new data-model elements for steps 1-7: everything comes from the existing `match_group`, `meeting_ticket` and `invitation` rows. Step 8 adds one nullable column, `participant.paused_at`, which the person approved.

## Deviations

- **Steps renumbered.** The person approved two more steps during the build. They're steps 7 and 8 here (the coordinator called them "step 8" and "step 9"), and Checks moved to step 9 so it stays last.
- **`waitingSince`.** No pool entry keeps the time it was created: `pool_entry.updated_at` changes on every missed round, and the plan allows no new column for steps 1-7. So `waitingSince` is when the person's latest counted meeting was approved, or `participant.created_at` if they have none.
- **`repeatPairs` isn't saved with the round.** Saving it would need a new `matching_round` column, and steps 1-7 allow no data-model changes. It's on the round's own result (`runRound().report`) and in the `matching.round_finished` log line. A report read back from the database doesn't have it, so the field is optional in `CoverageReport`.
- **Who the history is loaded for.** It covers the round's candidates plus the members of the city's pending groups, still in one query. Without those members, a +1 couldn't see that the joiner already met people in the group. Pending groups are now read before grouping instead of after it, and commitRound still re-checks them under lock.
- **Priority also applies inside the groupers.** `planBatches` and `extendGrouping` order people by priority themselves, not only through the round service. When the rule grouper has to cut a bucket, the cut now drops the people with the most meetings instead of the lowest budgets; within what's kept, budgets still stay together. With the live config (groups of 3-15, batches of up to 20) a bucket is never actually cut.
- **What "available" means (step 7).** A person counts as available when `availableCandidate` returns them: fewer than 3 upcoming meetings, plus at least one free time that overlaps none of them. That's the same rule normal grouping uses. A person whose free times are all taken isn't counted as waiting, isn't counted toward the threshold, and isn't pooled again by `profile.completed`.
- **`RoundService.ungrouped` renamed to `available`.** It now returns candidates who can take one more meeting. Its callers were updated: `triggers.ts`, `tests/u4/integration/u3-u4-race.test.ts` and `tests/u5/integration/reset.test.ts`.
- **Existing tests changed because their intent changed (steps 7-8, approved by the person):**
  - round-suite: "someone already in a meeting is not waiting: never counted as missing a round or +1" became the step 7 test. Missed rounds now count, and a +1 can happen at a time that doesn't overlap.
  - performance.test: the last check ("everyone still out is `not_this_round`") now applies only to people who are in no group. People who already have a meeting may still be `waiting` for another one.
  - round-suite: the first report `toEqual` gained `repeatPairs: 0`, and the Sevilla coverage row gained `onBreak: 0`. These are new fields, not changes to any grouping.
  - No existing exact-grouping expectation changed. Without history, the new code produces the old output exactly (checked against copies of the HEAD `ruleGroup` and `planBatches` on the live dataset).
- **The break switch can't be changed by a profile update.** `validatePatch` rejects `pausedAt` and `paused`, so the chat, the edit route, the stub route and agents (they all go through `updateProfile`) can't change it.
- **Demo data.** The seed dataset's `Profile` type leaves out `pausedAt`, so demo people are always looking.
- **What step 9's demo run showed** (`npx tsx scripts/demo-grouping.ts --two-rounds`, rule-based, U5 live dataset, 114 people): pairs that meet again in round 2 drop from 365 to 297 when round 1's meetings are past, and from 124 to 109 when they're upcoming. The gain is limited by the slot buckets (FR6.2): when a whole bucket fits in one group, everyone in it lands together again and there's nothing to spread. Placement doesn't change (102 and 97 placed, before and after). Possible follow-up, not in this plan: put people with several free slots into a different bucket than last time.
