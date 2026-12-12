# U3 fix: Claude grouping time-outs — Plan

**Problem (seen live, 2026-12-12):** the Madrid round (48 people, U5 "live" dataset) sent one Opus call for the whole city. It ran past the 25 s per-attempt limit, so the round fell back to rule-based grouping (slot + budget only). No `llm_call` row was written, because the call was aborted.
**Goal:** Claude, not the fallback, groups each city within the 60 s round limit, even for 48+ people. Grouping stays on `claude-opus-5-5` (the person's decision).
**Method:** TDD. Claude is replaced by `FakeLlm` in tests. The 80% floor stays unchanged.

## Steps

- [x] **1. Split before calling Claude.** Pure function `planBatches(candidates, ctx)` in `src/modules/matching/batches.ts`:
  - Bucket people by a shared slot, busiest slot first, the same order `ruleGroup` uses. Each person goes in exactly one bucket.
  - Split any bucket over `BATCH_MAX` (20) into balanced batches of at least `minGroup`.
  - Merge leftovers under `minGroup` into a batch that shares a slot with them. If none does, they go to the rule-based pass after Claude.

  Tests come first, about 8:
  - nobody is lost or duplicated,
  - every batch shares at least one slot,
  - every batch has at most 20 people,
  - 48 Madrid people make 3-4 batches.

- [x] **2. Parallel Claude calls.** `ClaudeGrouper.group` sends one call per batch with `Promise.all`, each with its own timeout of `min(remaining, 40 s)`:
  - A batch with invalid output retries once.
  - A batch that times out retries once if at least 15 s are left.
  - Only a batch that still fails falls back to `ruleGroup`, for that batch alone, so the other batches keep Claude's groups.
  - `usedFallback` becomes true only if any batch fell back. A new `fallbackBatches` count is added to the result.
  - The validation and aliasing per batch stay as they are now.

  Tests with `FakeLlm` (about 8) cover: all batches succeed, one batch times out then succeeds, one batch fails twice (only it falls back), and the deadline running out.

- [x] **3. Time limits.**
  - The per-attempt cap goes from 25 s to 40 s.
  - The grouping calls pass `timeoutMs`, and the `LlmPort` total budget (41 s) must not cut a call shorter than its own timeout. Check how `AnthropicLlm` combines `totalBudgetMs` with the request's `timeoutMs`, and keep a whole round under the 60 s `maxDuration`.
  - Test that a fake Claude taking 15 s per call over 4 parallel batches finishes inside the budget.
- [x] **4. Reason wording.** The system prompt asks for a reason about shared interests and goals, with no day, time or place.
  - After validation, strip any time-of-day or weekday phrase (EN/ES words like morning, afternoon, evening, weekend, weekday, mañana, tarde, noche, fin de semana, lunes…domingo) together with the clause joined to it. If that leaves the reason empty, use a neutral fallback.
  - The UI shows the real slot next to the reason, as it does today.

  Tests come first, about 4. One uses the live example "…over a weekend morning" on a weekday-afternoon group.

- [x] **5. Approver screen.** The city row already shows when the last round fell back. Add how many of its batches fell back ("Claude unavailable for 1 of 3 batches"), in EN and ES, so the approver knows to run it again. DOM test.
- [x] **6. Store the fallback count.** Add the count to the round record and the coverage report. `matching_round.fallback_batches` (int, default 0) and `matching_round.batches` (int, default 0: how many batches the round sent to Claude, the "of 3" in step 5) are added in an additive migration. Asked for by step 5.
- [x] **7. Checks.**
  - Run locally: unit and DOM tests, lint, format, typecheck and build.
  - Run the grouping demo script against the real Claude with U5's live dataset, and check that Madrid is grouped by Claude (no fallback) in under 60 s.
  - CI runs the integration tests.

## Assumptions

- `fallback_batches` and `batches` aren't named in any requirement. They exist so the approver can see a partial fallback (step 5).
- Batching by slot doesn't drop any valid group: a group must share a slot anyway (FR6.2). It does stop Claude from building one group out of two slot buckets. That's acceptable, because every member must share at least one slot.
