# U3 Matching — Build Plan

**Builds:** automatic per-city rounds, Claude grouping with validation and fallback, nobody-left-out, the coverage report, S7 city rows, and the S5 `waiting` / `not_this_round` statuses. It replaces the round stub.
**Stories:** US4.1-US4.4 (FR6.1-FR6.8, NFR1). **Contracts:** C1 (`matching_round`, `pool_entry`; `match_group` is U3's), C2 `listEligible`, C3 events, C4 `VenueLookup`, C8 `/api/matching/rounds` and `/api/matching/coverage`, C9 `LlmPort` (`claude-opus-5-5` for grouping), C10 `cityRows` slot.
**Method:** TDD (team rule). Each layer goes Red, then Green, then Refactor, with Claude replaced by `FakeLlm` in tests. The 80% line floor applies to `src/modules/matching/**`.

## Data model (additive migration `u3_matching`)

| Element                | Columns                                                                                                                                                                                                                          | Asked for by                                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `match_group` (extend) | `status` (enum `GroupStatus`: pending, approved, cancelled; default pending), `round_id` (FK, nullable)                                                                                                                          | FR6.6 (no one in two pending/approved groups), C3 source of truth; `round_id` ties groups to the coverage report (FR6.8) |
| `matching_round` (new) | `round_id`, `city`, `trigger` (enum: auto, manual), `status` (enum: running, finished, failed), `started_at`, `finished_at`, `eligible`, `placed`, `not_placed` (JSON `[{participantId, name, reason}]`), `used_fallback` (bool) | FR6.1 (one round at a time per city), FR6.8 coverage, AC4.2.4 fallback visible                                           |
| `pool_entry` (new)     | `pool_entry_id`, `participant_id` (unique FK), `city`, `rounds_missed` (int), `status` (enum `PoolStatus`: waiting, not_this_round), `updated_at`                                                                                | FR6.4 retries and the +1 fallback, the S5 status                                                                         |

A unique partial index on `matching_round(city) WHERE status = 'running'` enforces one running round per city (AC4.1.2).

## Steps

- [x] **1. Domain: hard filters and validation (pure).** In `src/modules/matching/filters.ts`, `validate.ts` and `slot-time.ts`, cover:
  - Candidates are split by city and shared slot.
  - The budget cap is the group's minimum, and a usable venue must exist (`price <= cap`).
  - Claude's output is checked for shape and hard filters, with groups of 3-15, no duplicate or unknown ids, and a reason.
  - The earliest shared slot is converted to a date and time (moved from the round stub).

  Tests come first, about 15.

- [x] **2. Domain: rule-based grouper (pure).** `src/modules/matching/rule-grouper.ts`:
  - It buckets people by slot and then by budget, and chunks each bucket into groups of 3-15. Small remainders join an existing chunk when there's room.
  - It is the fallback and the time-out path. A 114-person run finishes in well under 1 s.

  Tests come first, about 8.

- [x] **3. Claude grouper.** `src/modules/matching/claude-grouper.ts` builds one call per city with `claude-opus-5-5`:
  - The fixed `system` prompt holds the rules. The candidates go into `messages` as JSON data only (NFR6.1). A `jsonSchema` defines the `{groups: [{memberIds, reason}]}` reply.
  - If the output is invalid, it retries once, then falls back to rule-based grouping (AC4.2.4).
  - If the 60 s round budget runs out, or on `LlmTimeout` or `LlmUnavailable`, it also falls back.

  Tests use `FakeLlm`: good output, malformed output then good, malformed twice, a filter breach, and a timeout. About 8 tests.

- [x] **4. Round service.** `src/modules/matching/round-service.ts` runs a round for one city. It:
  - claims the city's running lock and loads eligible people (`listEligible` minus people in pending or approved groups),
  - groups them,
  - saves the groups with `status` pending in one transaction,
  - updates the pool: placed people leave it, unplaced people get `rounds_missed++`,
  - after 2 missed rounds, puts each person into the best-fitting pending group under 15 that passes the filters (+1), else marks them `not_this_round`,
  - writes the coverage report,
  - publishes `group.formed` per new group after commit.

  It uses a store interface with Prisma and in-memory versions. Tests come first, about 12. They run as a shared suite on memory and on Postgres, like U1.

- [x] **5. Triggers and event handlers.** `src/modules/matching/triggers.ts`:
  - On `profile.completed`, it adds the person to the pool. A round starts when the city has at least `MATCHING_ROUND_THRESHOLD` (default 6) waiting and no round is running.
  - On `member.released`, the person goes back to the pool. On `meeting.cancelled`, the group becomes `cancelled` and its remaining members go back to the pool. On `meeting.approved`, the group becomes `approved`.
  - Each round first re-pools anyone whose group has no live ticket (the C3 recovery).

  All handlers are idempotent. Tests come first, about 8.

- [x] **6. Status provider.** The provider returns `waiting` or `not_this_round` from `pool_entry`, and `null` when the person is not in the pool. It is registered at start-up. Tests come first, about 4.
- [x] **7. Venue lookup (temporary).** `src/stubs/venue-lookup-stub.ts` implements `VenueLookup` over the `venue` table. U3 needs it for the hard filter, and U4 replaces it. Tests about 3.
- [x] **8. API.**
  - `POST /api/matching/rounds` takes `{city}`, needs an approver and the same-origin check, and returns `{roundId}`. It answers 409 when a round is already running.
  - `GET /api/matching/coverage` needs an approver and returns the C8 rows.

  Both use zod at the boundary and set `maxDuration` 60. Tests come first, about 8.

- [x] **9. S7 city rows (`src/slots/approver/city-rows.tsx`).** One row per demo city shows: waiting count, placed/eligible, the last round's coverage with the not-placed names and reasons, and a "Run a round now" button with `data-testid`. It has EN and ES text. DOM tests come first, about 4.
- [x] **10. Wiring.** In `src/stubs/register.ts`, the U3 round service and status provider replace `RoundStub`. The stub file and its tests are removed, and the U1 integration tests that relied on it are updated to the real round. The Playwright skeleton journey stays green: 5 seeded Madrid people plus 1 new person makes 6, which meets the threshold, so the round runs.
- [x] **11. Performance check.** A test builds 114 people over 4 cities with the fake Claude, adds a 2 s delay per city call, and asserts the round finishes in under 60 s (AC4.2.6). A pool shaped like the kit data must also place at least 95% of people (AC4.4.2).
- [ ] **12. Verify and PR.** Lint, format, typecheck and the unit and DOM tests run locally. CI runs the integration tests and e2e. Then I open the PR.

## Assumptions

- `match_group.round_id` and `matching_round.used_fallback` aren't named in any requirement. They exist so the coverage report and the demo can show which round formed a group and whether the fallback was used.
- The temporary `VenueLookup` (step 7) lives under `src/stubs/` so U4 can replace it in place.
- The +1 fallback runs inside the round that hits a person's third miss. The requirement says "the next 2 rounds", so 2 misses come first, then +1.
- (Build) The C8 "waiting" count and the automatic threshold count complete people in the city who are in no pending or approved group (listEligible minus grouped), not only `pool_entry` rows, so the seeded simulated people count towards the threshold. A person enters `pool_entry` on `profile.completed` or when a round does not place them.
- (Build) `matching_round.not_placed` entries are `{participantId, name, reason, status}`: `reason` is a code (`no_venue`, `no_shared_slot`, `not_grouped`, `no_group_fits`) that S7 translates (EN/ES), and `status` is the person's S5 status after the round. The coverage rows add `running` and `lastRound` to the C8 fields (additive).
- (Build) A +1 joins only a pending group whose fixed `shared_slot` the person has free, and the group's `budget_cap` drops to the person's budget when it is lower, as long as a venue still fits. U4 reads members from `match_group`, so no new event is needed.
- (Build) The round releases its city lock only after `group.formed` has been published, so the C3 recovery in the next round never cancels a group whose ticket is still being created. A `running` round older than 2 x 60 s is treated as crashed and marked `failed`.
- (Build) The round runs inline in the request that completes the profile, so `src/app/api/stub/profile/route.ts` now has `maxDuration = 60` (U2's and U6's profile routes need the same).
- (Build) Claude receives short aliases (`c1`, `c2`, ...) instead of participant ids, and never names or emails. People Claude leaves out are still offered to the rule-based grouper in the same round.
