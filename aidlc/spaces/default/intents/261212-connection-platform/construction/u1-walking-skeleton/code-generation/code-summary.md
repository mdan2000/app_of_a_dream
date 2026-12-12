# Code Summary — u1-walking-skeleton

## What was built

One Next.js 16 app (App Router, TypeScript strict) at the repository root, with Prisma 6 on Postgres:

- **Shared libraries** (`src/lib/`): config (fails fast naming missing variables; runtime vs seed), JSON logger (emails masked, secrets dropped), signed session cookie (HMAC-SHA256, HttpOnly, SameSite=Lax, Secure in production, browser-session cookie plus a 12 h `issuedAt` check), C3 typed event bus (failing handlers logged, never rethrown), C9 `LlmPort` (`FakeLlm`, `AnthropicLlm` with a per-attempt timeout, one retry on 429/5xx, a 41 s total budget, one `llm_call` row per call, server-side refusal fallbacks), internal-token constant-time check, EN/ES dictionaries, Prisma client with connection errors mapped to `ServiceUnavailable`, the `withRequest` route wrapper (request id, CSRF Origin check, error mapping) and the zod boundary schemas.
- **Contracts** (`src/contracts/`): C1 table registry, C2 `IdentityPort`, C3 events, C4 venues, C8 status, C9 LLM.
- **Identity** (`src/modules/identity/`): BR1.1-BR1.11 in a service over a repository interface, with a Prisma repository.
- **Status merge** (`src/modules/status/`): `/api/me/status` (W4).
- **Skeleton stubs** (`src/stubs/`): round stub (U3), ticket stub with the `invited` status provider (U4), and `register.ts`, the one file each later unit edits to swap its stub.
- **Routes** (`src/app/api/**`, `src/app/internal/**`): participant and approver sign-in, sign-out, profile stub PATCH, `/api/me/status`, tickets list and approve, invitation, health, MCP (stateless Streamable HTTP with a `health` tool), and the C6 internal stub.
- **Screens**: S1, S2 (C10 slots), S3 profile stub (5 questions), S5 (status card, profile and channel slots), S6 plain invitation, S7 (city-rows and ticket-list slots). A header with an EN/ES toggle that updates `<html lang>`. `data-testid` on every interactive element.
- **Data**: `prisma/schema.prisma`, migrations `20261212120000_init` and `20261212120100_participant_city_status_index`, an idempotent `prisma/seed.ts`, `scripts/spend.ts`, `scripts/warm-up.ts`.
- **Delivery**: `.github/workflows/ci.yml`, `.github/workflows/post-deploy.yml`, `vercel.json`, `scripts/vercel-build.sh` (migrations only when `VERCEL_ENV=production`), `e2e/post-deploy.spec.ts`, and `docs/SETUP.md`.

## Tests

| Project | Files | Result on this machine |
|---|---|---|
| unit (node) | 13 | 97 passed |
| dom (jsdom) | 3 | 15 passed |
| integration (real Postgres) | 5 (`schema`, `identity`, `stubs`, `api`, `seed`) | **Not executed**: no Docker or Postgres on this machine (`TEST_DATABASE_URL` unset) |
| Playwright (`e2e/u1-skeleton.spec.ts`) | 2 tests | **Not executed**: needs the test database and the built app |

The Identity, stubs and API behaviour suites (`tests/u1/suites/`) run twice: on real Postgres in the integration project, and on in-memory stores in the unit project. So the behaviour ran here; the Prisma queries did not.

Coverage of the tests that need no database: 82.63% lines on `src/lib/**`, `src/modules/**` and `src/stubs/**` (floor 80%). The CI gate measures the full suite, integration included.

## `npm run verify` (2026-12-12, local)

| Step | Result |
|---|---|
| `npm run lint` | pass |
| `npm run format:check` | pass |
| `npm run typecheck` | pass |
| `npm run test:coverage` | **stops**: the integration globalSetup throws `TEST_DATABASE_URL is not set`, so verify ends here |
| `npm run build` (run separately) | pass |
| `npm run e2e` (run separately) | **not runnable**: the web server cannot become healthy without a database (`Timed out waiting 120000ms from config.webServer`) |

## Deviations from the plan

1. Table-registry checks live in `tests/u1/unit/tables.test.ts` (no database needed), not `schema.test.ts`.
2. The database reset is split: `tests/setup/db.ts` (once per run) and `tests/setup/db-each.ts` (per-test truncation).
3. Extra in-memory test runs (`identity-rules`, `stubs-memory`, `api-memory`, `lib/db`).
4. The shadcn-style components use Tailwind only (no cva, tailwind-merge or Radix).
5. Tooling installed beyond the plan's list, needed by the configs the plan names: typescript 5.9, eslint 9, eslint-config-next, typescript-eslint, prettier, @tailwindcss/postcss, postcss, @testing-library/dom, @types/*. Prisma is pinned to 6.19.3.
6. The `.gitignore` block also ignores `node_modules/`, `.next/`, `coverage/`, Playwright output, `next-env.d.ts` and `*.tsbuildinfo`.
7. There are two migrations (`init` plus the Step 5 index), not yet applied to any database. There is also a unique constraint on `invitation (ticket_id, participant_id)`, which enforces the plan's "no duplicate invitations" rule. No other columns or tables were added.
8. The Claude adapter turns on the API's server-side fallback (beta header) and turns off the SDK's built-in retries, so the port's own one-retry budget applies.

## Fixes after review (the person approved with R-01 and R-02 fixed)

- R-01: `readCookie` in `src/lib/session.ts` returns null on a malformed percent sequence, so the request counts as signed out instead of failing with a 500. Tests are in `tests/u1/unit/lib/session.test.ts`.
- R-02: `safeRequestId` in `src/lib/http.ts` accepts a client `x-request-id` only if it is 1-64 characters of `[A-Za-z0-9_-]`, and otherwise generates a new id. Tests are in `tests/u1/unit/lib/request-id.test.ts`.
- Each fix went red first, then green. The local suites now pass 118 tests across 17 files, and the type check, lint and format checks pass.

## Known issues

- `npm audit` reports 4 high findings. All are in the Prisma CLI's own dependencies, and the fix is the Prisma 7 major release, which was not applied.
- The integration tests and Playwright tests first run in CI. The `ci.yml` workflow has a Postgres 16 service.

To run everything: `docker compose -f docker-compose.test.yml up -d`, set `TEST_DATABASE_URL` and `SESSION_SECRET` in `.env.test`, run `npx playwright install chromium`, then run `npm run verify`.
