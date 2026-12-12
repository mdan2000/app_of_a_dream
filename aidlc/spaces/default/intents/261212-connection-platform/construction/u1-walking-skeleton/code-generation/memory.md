<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

- 2026-12-12T13:20:00Z — Registry assertions moved from `schema.test.ts` to the unit file `tests/u1/unit/tables.test.ts` (no database needed).
- 2026-12-12T13:20:00Z — The once-per-run reset is a Vitest globalSetup (`tests/setup/db.ts`). The per-test truncation is `tests/setup/db-each.ts`, because a globalSetup cannot register `beforeEach`.
- 2026-12-12T13:20:00Z — The Identity, stubs and API tests are shared suites (`tests/u1/suites/`). They run on Prisma (integration) and on in-memory fakes (unit), so the behaviour is verified without Postgres.
- 2026-12-12T13:20:00Z — The shadcn components are hand-written with Tailwind only: no cva, tailwind-merge or Radix, which the plan does not name. Tooling installed beyond the plan's list but needed by its named configs: typescript 5.9, eslint 9, eslint-config-next, typescript-eslint, prettier, @tailwindcss/postcss, postcss, @testing-library/dom, @types/*.
- 2026-12-12T13:20:00Z — The `.gitignore` block also ignores `node_modules/`, `.next/`, `coverage/`, Playwright output, `next-env.d.ts` and `*.tsbuildinfo`, not only `.env*`.
- 2026-12-12T13:20:00Z — The DOM tests use plain assertions, because `@testing-library/jest-dom` is not in the plan.

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
- 2026-12-12T12:57:00Z — Docker and Postgres are not installed on this machine (`docker: command not found`, no `psql`/`postgres`), so the integration project (real Postgres) cannot run here. It runs in CI against the Postgres 16 service container.

## Red — Data model / database behavior (Step 3)
- `npx vitest run tests/u1/unit/tables.test.ts --project unit` → `Error: Cannot find package '@/contracts/tables' imported from tests/u1/unit/tables.test.ts` — Test Files 1 failed (1).
- `npx vitest run tests/u1/integration/schema.test.ts --project integration` → `Error: TEST_DATABASE_URL is not set. Start Postgres with docker compose ...` (globalSetup). Not a failure for the right reason: no database on this machine; the schema assertions are unexecuted here.

## Red — Shared libraries (Step 7)
- `npx vitest run tests/u1/unit/lib --project unit` → Test Files 7 failed (7), Tests: no tests. Key lines: `Cannot find package '@/lib/config'`, `'@/lib/events'`, `'@/lib/i18n'`, `'@/lib/internal-token'`, `'@/contracts/llm'`, `'@/lib/log'`, `'@/lib/session'`.

## Red — Identity business logic (Step 10)
- `npx vitest run tests/u1/unit/identity-rules.test.ts --project unit` → `Cannot find package '@/modules/identity/routing'` — Test Files 1 failed (1), no tests.
- `npx vitest run tests/u1/integration/identity.test.ts --project integration` → `Error: TEST_DATABASE_URL is not set` (no Postgres here; unexecuted). The same behaviour suite (`tests/u1/suites/identity-suite.ts`) also runs on an in-memory repository inside the unit file, so the BR1.x behaviour has a real Red/Green here.

## Red — API / endpoints (Step 16)
- `npx vitest run tests/u1/unit/api-memory.test.ts --project unit` → `Cannot find package '@/app/api/auth/approver/route' imported from tests/u1/suites/api-suite.ts` — Test Files 1 failed (1), no tests.
- `npx vitest run tests/u1/integration/api.test.ts --project integration` → `Error: TEST_DATABASE_URL is not set` (unexecuted here).

## Red — Frontend behavior (Step 19)
- `npx vitest run --project dom` → Test Files 3 failed (3), no tests. Key lines: `Failed to resolve import "@/components/app-header" from "tests/u1/unit/ui/sign-in.dom.test.tsx"`, `Failed to resolve import "@/components/i18n-provider"` (status-card, ticket-list).
- `e2e/u1-skeleton.spec.ts` written now; not run here (needs the Postgres test database and the built app; no Docker/Postgres on this machine).

## Red — Seed (Step 22)
- `npx vitest run tests/u1/integration/seed.test.ts --project integration` → `Error: TEST_DATABASE_URL is not set` (unexecuted here).
- `npx tsc --noEmit` → `tests/u1/integration/seed.test.ts(4,22): error TS2307: Cannot find module '../../../prisma/seed'`.

## Red — Skeleton stubs (Step 13)
- `npx vitest run tests/u1/unit/stubs-memory.test.ts --project unit` → `Cannot find package '@/modules/status/status-service' imported from tests/u1/suites/stubs-suite.ts` — Test Files 1 failed (1), no tests.
- `npx vitest run tests/u1/integration/stubs.test.ts --project integration` → `Error: TEST_DATABASE_URL is not set` (unexecuted here).
