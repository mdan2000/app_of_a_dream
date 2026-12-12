<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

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
