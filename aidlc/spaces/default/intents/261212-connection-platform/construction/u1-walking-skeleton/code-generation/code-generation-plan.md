# Code Generation Plan — u1-walking-skeleton

## Summary

- Builds: the deployable Next.js skeleton: sign-in (participant and approver), sessions, EN/ES, Identity, event bus, LlmPort, health and MCP route, and crude profile → round → ticket → invitation stubs joined end to end
- Touches: repo root config (`package.json`, `tsconfig.json`, ESLint/Prettier, Vitest, Playwright, `.github/workflows/`), `prisma/`, `src/` (app, contracts, lib, modules, stubs), `tests/u1/`, `e2e/`
- Tests: about 45 Vitest tests (unit + integration against Postgres) across 7 components, plus 1 Playwright skeleton journey with accessibility checks

**Builds on:** `functional-design/` (functional-spec W1-W7, rules BR1.1-BR1.11, entities), `nfr-design/` (security, performance, reliability, observability), `infrastructure-design/` (single Vercel app, Neon, CI/CD), contracts C1, C2, C3, C8 (`/api/me/status`), C9, C10 in `inception/contract-design/contract-summary.md`, stories US1.1 and US1.2.

**Layout:** one Next.js (App Router, TypeScript strict) app at the repo root. The infrastructure decision (Q1: MCP inside the Vercel app) leaves one deployable, so the `apps/*` + `packages/*` split from NFR design becomes folders: `src/lib/{config,log,llm,events,db,session,i18n}` (shared, owned by U1), `src/contracts/` (C1-C10 types), `src/modules/identity/`, `src/stubs/` (skeleton stubs replaced by U2-U4), `src/app/` (screens and routes). Each later unit works in its own `src/modules/<unit>/` folder.

## Assumptions

- `Step 6` adds table `llm_call` (`id`, `model`, `input_tokens`, `output_tokens`, `ms`, `created_at`): asked for by `infrastructure-design/monitoring-design.md` (review Major 2: spend persisted), not by a requirement.
- `Step 6` creates only the tables the skeleton journey uses (`participant`, `approver_account`, `venue`, `match_group`, `meeting_ticket`, `invitation`, `llm_call`). The other C1 tables (`chat_conversation`, `agent_link`, `agent_outbox`, `matching_round`, `pool_entry`, `delivery_record`, `dataset`) are listed in the table registry but created by their owning units' own additive migrations, so no one designs another unit's columns.
- `Step 6` stub tables get only the columns the C3/C4 payloads name; owning units add columns later with additive migrations.

## Steps

### Setup

- [x] **Step 1 — Project structure and production configuration** (all stories). `npx create-next-app` equivalent by hand: `package.json` (Node 22, scripts `dev`, `build`, `lint`, `format:check`, `typecheck`, `test`, `test:coverage`, `e2e`, `seed`, `spend`, `verify`), `tsconfig.json` (`strict: true`), `next.config.ts`, Tailwind + shadcn/ui init (`components.json`, `src/components/ui/{button,input,label,card}.tsx`), `eslint.config.mjs` (Next + typescript-eslint), `.prettierrc`, `.env.example` (placeholder names only, BR1.7), add `.env*` except `.env.example` to the person's `.gitignore` (needed for BR1.7; one line block appended, nothing else changed). Dependencies: `next`, `react`, `react-dom`, `@prisma/client`, `prisma`, `zod`, `bcryptjs`, `@anthropic-ai/sdk`, `@modelcontextprotocol/sdk`, `tailwindcss`, dev `vitest`, `@vitest/coverage-v8`, `@testing-library/react`, `jsdom`, `@playwright/test`, `tsx`.
- [x] **Step 2 — Test runner bootstrap.** `vitest.config.ts` (node env default, jsdom for `*.dom.test.tsx`; coverage v8 with an 80% line threshold on `src/lib/**`, `src/modules/**`, `src/stubs/**`; screens and scripts excluded per team rule), `tests/setup/db.ts` (connects to `TEST_DATABASE_URL`, runs `prisma migrate reset --force --skip-seed` once per run, truncates registered tables between tests), `docker-compose.test.yml` (Postgres 16 on 5433), `playwright.config.ts`. A first trivial test `tests/u1/unit/smoke.test.ts` proves `npx vitest run tests/u1` runs.

### Data model / database behavior (C1, entities.md)

- [x] **Step 3 — Red:** `tests/u1/integration/schema.test.ts`: participant email unique and stored lower-case by the repository path; `profile_status` defaults `incomplete`; `invitation_channel` defaults `app`; `free_slots` stores an array; `approver_account` email unique; `match_group.member_ids` round-trips; registry in `src/contracts/tables.ts` lists every C1 table (all 13 names) in reverse-FK-safe order. Record the failing output.
- [x] **Step 4 — Green:** `prisma/schema.prisma` + first migration with:
  - `participant`: `participant_id` (cuid, PK), `name`, `email` (unique), `city` (enum City incl. Other, nullable), `interests_goals`, `help_with`, `comfort_level`, `preferred_group_size` (enum), `free_slots` (Slot[]), `budget_max`, `invitation_channel` (enum, default app), `profile_source` (enum, default chat), `profile_status` (enum, default incomplete), `is_simulated` (default false), `dataset_tag`, `created_at` — entities.md Participant, FR1.1, FR2.2, FR4.2.
  - `approver_account`: `email` (PK), `display_name`, `password_hash` — entities.md ApproverAccount, FR1.2.
  - `venue`: `venue_id`, `city`, `name`, `address`, `host_name`, `price_per_person` — C4 Venue, W3 step 3.
  - `match_group`: `group_id`, `city`, `member_ids` (text[]), `shared_slot`, `slot_date_time`, `budget_cap`, `reason`, `created_at` — C3 group.formed, W3 step 2.
  - `meeting_ticket`: `ticket_id`, `group_id` (FK), `venue_id` (FK, nullable), `status` (pending | approved), `created_at`, `approved_at` — W3 step 3, C8 tickets.
  - `invitation`: `invitation_id`, `ticket_id` (FK), `participant_id` (FK), `created_at` — W3 step 3-4.
  - `llm_call` — see Assumptions.
  - `src/contracts/tables.ts` registry (C1).
- [x] **Step 5 — Refactor** while green (index on `participant(city, profile_status)` for BR1.10).
- [x] **Step 6** — (the Step 4 migration is the one `Assumptions` names; no separate action.)

### Shared libraries (NFR design)

- [x] **Step 7 — Red:** `tests/u1/unit/lib/*.test.ts`:
  - config: missing variable names it; seed-only variables not required at runtime.
  - log: emails masked; passwords, cookies and tokens never written; `requestId` included.
  - session: sign/verify round-trip; tampered signature → null; older than 12 h → null; role preserved.
  - events: handlers called after publish; a throwing handler is logged and does not throw into the publisher; other handlers still run.
  - llm: `FakeLlm` and `AnthropicLlm` behind `LlmPort` (C9); timeout → `LlmTimeout`; one retry on 429/5xx then `LlmUnavailable`; total time within `LLM_TOTAL_BUDGET_MS`; a `llm_call` row written per call, insert failure logged not thrown; user text only in `messages`, never in `system` (NFR6.1).
  - internal token: constant-time compare.
  - i18n: every key present in both EN and ES.
- [ ] **Step 8 — Green:** `src/lib/config.ts`, `src/lib/log.ts`, `src/lib/session.ts` (HMAC-SHA256 signed cookie, `HttpOnly`, `Secure` in prod, `SameSite=Lax`, session cookie with no `Max-Age` so it ends when the browser closes, plus `issuedAt` 12 h check — W7, review minor), `src/lib/events.ts` (C3 typed bus), `src/lib/llm/{port,anthropic,fake}.ts` (C9; models `claude-sonnet-5-5` default, `claude-opus-5-5` for grouping callers), `src/lib/internal-token.ts`, `src/lib/i18n/{en,es}.ts`, `src/lib/db.ts` (Prisma client on pooled URL; Prisma connection errors mapped to `ServiceUnavailable`), `src/contracts/{identity,events,llm,venues,status,tables}.ts`.
- [ ] **Step 9 — Refactor** while green.

### Business logic — Identity (C2, BR1.1-BR1.11)

- [ ] **Step 10 — Red:** `tests/u1/integration/identity.test.ts` (real Postgres) and `tests/u1/unit/identity-rules.test.ts`:
  - BR1.1 new email creates participant; BR1.3 blank name / 81-char name / bad email rejected naming the field.
  - BR1.2 resume routing for each of the 5 conditions in order (status provider faked to return invited).
  - BR1.5 approver verify: right password → session; wrong password and unknown email → same `denied`.
  - BR1.11 `getParticipant` unknown → NotFound; `requireApprover` with none/participant session → Forbidden.
  - BR1.8 completion: all parts → complete; publishes `profile.completed` only on the false→true eligibility change; city Other → complete but no event; Other → Madrid publishes; removing a part → incomplete, no event.
  - BR1.9 agent channel rejected for chat source; source mapping first-write only; `edit` never changes source.
  - BR1.10 `listEligible` returns complete + that city only; unknown city → [].
- [ ] **Step 11 — Green:** `src/modules/identity/{service,repository,rules,routing}.ts` implementing `IdentityPort`; bcrypt compare with a dummy hash for unknown emails (equal work, security-design).
- [ ] **Step 12 — Refactor** while green.

### Business logic — skeleton stubs (W3, W4; replaced by U2/U3/U4)

- [ ] **Step 13 — Red:** `tests/u1/integration/stubs.test.ts`:
  - round stub: on `profile.completed` takes the participant plus same-city simulated people sharing a slot, 3-5 total; fewer than 3 → no group; publishes `group.formed` with slotDateTime rule (weekday → next Tuesday, weekend → next Saturday; 10:00/16:00/19:30) and budgetCap = lowest budget; a participant already in a group is ignored (idempotent).
  - ticket stub: on `group.formed` creates one pending ticket; approve with the seeded venue publishes `meeting.approved` and creates one invitation per member; approving twice → `already_approved`, no duplicate invitations.
  - status: city Other → `out_of_area` without asking providers; provider precedence cancelled > invited > not_this_round > waiting; no answer → waiting.
- [ ] **Step 14 — Green:** `src/stubs/round-stub.ts`, `src/stubs/ticket-stub.ts` (implements a `StatusProvider` for invited), `src/modules/status/status-service.ts` (U1-owned `/api/me/status` merge), `src/stubs/register.ts` (wires handlers and providers at start-up; one file each later unit edits to swap its stub).
- [ ] **Step 15 — Refactor** while green.

### API / endpoints (C8, security-design)

- [ ] **Step 16 — Red:** `tests/u1/integration/api.test.ts` calling the route handlers with `Request` objects:
  - `POST /api/auth/participant` 200 + cookie + `next` route; 400 `{field,message}` for bad body.
  - `POST /api/auth/approver` 200 + cookie; 401 "Not an approver account".
  - `POST /api/auth/sign-out` clears the cookie.
  - Cross-origin `Origin` on any POST → 403 (CSRF).
  - `PATCH /api/stub/profile` (profile stub answers) requires a participant session; applies `updateProfile`.
  - `GET /api/me/status` requires a participant session.
  - `GET /api/meetings/tickets` and `POST /api/meetings/tickets/{id}/approve`: 403 without approver session, 403 with participant session, 200 with approver.
  - `GET /api/invitations/{id}` only for that invitation's participant.
  - `GET /api/health` 200 `{status:"ok"}`; 503 `{status:"degraded"}` when the DB check fails (faked).
  - `POST /api/mcp` answers the MCP `initialize` and a `health` tool (stateless Streamable HTTP); `INTERNAL_TOKEN` route stub `POST /internal/agent-invitations` → 401 on a bad token, 404 otherwise (U6 fills it).
- [ ] **Step 17 — Green:** route handlers under `src/app/api/**/route.ts` with zod schemas, `requireApprover` first in every approver route, `withRequest` wrapper (requestId, logging, `ServiceUnavailable` → 503 JSON), `maxDuration` set per infrastructure-specification.
- [ ] **Step 18 — Refactor** while green.

### Frontend behavior (S1, S2-S7 shells, C10)

- [ ] **Step 19 — Red:** `tests/u1/unit/ui/*.dom.test.tsx` (Testing Library): S1 Continue disabled until name and email non-blank; field error shown and typed values kept; "I approve meetings" reveals Password; language toggle switches every label and the `lang` attribute; S5 status card renders each status text; S7 lists a ticket and calls approve. Playwright `e2e/u1-skeleton.spec.ts` (written now, red): sign in new participant → S2 → our agent → answer 5 stub questions → S5 shows waiting then invited after an approver signs in on a second context and approves → S6 shows time, venue, host; every input has a label; Tab order on S1.
- [ ] **Step 20 — Green:** `src/app/layout.tsx` (header, EN/ES toggle, `lang`), `src/app/page.tsx` (S1), `src/app/connect/page.tsx` (S2 with C10 slots `agentOptions`, `ourAgentOption`), `src/app/chat/page.tsx` (S3 profile stub: 5 fixed questions), `src/app/me/page.tsx` (S5 with `statusCard`, `profile`, `channel` slots), `src/app/invitation/[id]/page.tsx` (S6 plain), `src/app/approver/page.tsx` (S7 with `cityRows`, `ticketList` slots; bare ticket list + Approve). `data-testid` on every interactive element. Signed-out users routed to S1.
- [ ] **Step 21 — Refactor** while green.

### Seed, scripts, environment and build configuration (W5, infrastructure design)

- [ ] **Step 22 — Red → Green:** `tests/u1/integration/seed.test.ts` (seed is idempotent; approver password stored hashed; 4 venues at 0 €; 5 Madrid simulated participants complete with weekday-evening, budget 10, comfort 3, medium, `datasetTag` skeleton). Then `prisma/seed.ts` (`npm run seed`; reads `SEED_APPROVER_*` and optional `SMOKE_APPROVER_*`), `scripts/spend.ts` (`npm run spend`, sums `llm_call` per model), `scripts/warm-up.ts` (calls `/api/health` and `/api/mcp`).
- [ ] **Step 23 — CI/CD and deploy config:** `.github/workflows/ci.yml` (gitleaks, lint, format check, typecheck, migrate on Postgres service, `test:coverage`, build, Playwright e2e with `LLM_MODE=fake`), `.github/workflows/post-deploy.yml` (`deployment_status`, Production success only, smoke against `PROD_URL`), `vercel.json` (region `fra1`, `maxDuration` per route), `scripts/vercel-build.sh` (`prisma migrate deploy` only when `VERCEL_ENV=production`, then `next build`), `e2e/post-deploy.spec.ts`. `npm run verify` = lint + typecheck + `test:coverage` + build + e2e.

### Documentation and traceability

- [ ] **Step 24 — Docs:** `docs/SETUP.md` (local setup, env variables, Vercel/Neon one-time setup, rollback steps, free-tier limits, how a unit replaces its stub via `src/stubs/register.ts`). The person's `README.md` gets one link line to `docs/SETUP.md` only.
- [ ] **Step 25 — Run** `npm run verify` locally and record the result in `code-summary.md`.

## Story → Step Traceability

| Story / rule | Steps |
|---|---|
| US1.1 participant sign-in and resume (BR1.1-BR1.4) | 3-5, 10-12, 16-21 |
| US1.2 approver sign-in (BR1.5, BR1.6, BR1.11) | 10-12, 16-18, 20 |
| BR1.7 no secrets | 1, 8, 23 |
| BR1.8-BR1.10 profile completion, channel, eligibility | 10-12 |
| Skeleton journey W3/W4 | 13-15, 19-20, 22 |
| NFR2, NFR3, NFR4-NFR6, NFR9, NFR10 | 7-9, 16-18, 22-23 |

## Testing Contract

```json
{
  "version": 1,
  "methodology": "tdd",
  "source": "team",
  "ordering": "For each testable layer, we first write a failing test, then write the code that makes it pass, and repeat layer by layer before the pull request merges.",
  "scope": "mvp",
  "test_strategy": "standard",
  "project_type": "greenfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop`, `classic` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    },
    {
      "layer": "team",
      "text": "- **Methodology**: tdd\n- **Methodology evidence**: In the interview the team chose writing tests before the\n  code (Q3, answer B: \"Before: write a failing test, then the code (TDD)\") over the\n  framework default of testing after, and confirmed it in the summary.\n- **Ordering**: For each testable layer, we first write a failing test, then write the\n  code that makes it pass, and repeat layer by layer before the pull request merges.\n- Coverage: at least 80% line coverage on core logic only (matching, profiles,\n  tickets). Screens and demo-data scripts are not counted. Coverage is checked in CI\n  before merge, and a pull request below the floor does not merge.\n- Tests run in CI on every pull request, and a pull request with failing tests does not\n  merge.\n- Suggestion: Vitest as the test runner; fakes in place of Claude and Muse/Dots in unit\n  tests so they are fast, free and repeatable; one end-to-end smoke test of the demo\n  journey against the deployed app."
    }
  ],
  "obligations": {
    "strategy": "standard",
    "strategy_volume": [
      "Five to eight tests per component.",
      "Unit tests plus integration tests for key boundaries.",
      "Add E2E, performance, or security tests when requirements demand them."
    ],
    "scope_floor": [
      "Meet an 80% line-coverage floor.",
      "Run the selected tests in CI before merge."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "tdd",
    "runner_step": "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - Red: write the failing tests and record the failing command output.",
      "Data model / database behavior - Green: implement only enough behavior to pass.",
      "Data model / database behavior - Refactor: improve the implementation while tests stay green.",
      "Repository / data access - Red: write the failing tests and record the failing command output.",
      "Repository / data access - Green: implement only enough behavior to pass.",
      "Repository / data access - Refactor: improve the implementation while tests stay green.",
      "Business logic - Red: write the failing tests and record the failing command output.",
      "Business logic - Green: implement only enough behavior to pass.",
      "Business logic - Refactor: improve the implementation while tests stay green.",
      "API / endpoint - Red: write the failing tests and record the failing command output.",
      "API / endpoint - Green: implement only enough behavior to pass.",
      "API / endpoint - Refactor: improve the implementation while tests stay green.",
      "Frontend behavior - Red: write the failing tests and record the failing command output.",
      "Frontend behavior - Green: implement only enough behavior to pass.",
      "Frontend behavior - Refactor: improve the implementation while tests stay green.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:9c7597d79b8dfc8c0b9e8b0089dbc6b451c5df12c0171917b852e125435907d1",
  "contract_sha256": "sha256:8cad7dd488866ed5289849ddd0144deec4d9e3c5d3790f01182aa252df6ca49c"
}
```
