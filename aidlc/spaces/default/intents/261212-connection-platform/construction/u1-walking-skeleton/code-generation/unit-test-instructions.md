# Unit Test Instructions — u1-walking-skeleton

## Framework and configuration

- Vitest (`vitest.config.ts`) with `@vitest/coverage-v8`; jsdom only for `*.dom.test.tsx`.
- Integration tests use a real Postgres 16 from `docker-compose.test.yml` (port 5433). `tests/setup/db.ts` resets the schema once per run and truncates the registered tables between tests.
- Playwright (`playwright.config.ts`) for the skeleton journey; it starts the built app on port 3100 against the test database with `LLM_MODE=fake`.

## Prerequisites (once)

```bash
docker compose -f docker-compose.test.yml up -d
```

Set `TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/app_test` and `SESSION_SECRET` (any 32+ characters) in `.env.test` (git-ignored; `.env.example` lists the names).

## Run this unit's tests

Runnable from Step 2 onward (before the first Red):

```bash
npx vitest run tests/u1
```

Coverage for this unit's tests, as its own command (the threshold can exit non-zero on its own; nothing runs after it):

```bash
npx vitest run tests/u1 --coverage
```

Skeleton journey (from Step 19 onward):

```bash
npx playwright test e2e/u1-skeleton.spec.ts
```

## Expected coverage

- Team floor: at least 80% line coverage on core logic (`src/lib/**`, `src/modules/**`, `src/stubs/**`); screens and scripts excluded. The floor is set for the whole project: Build and Test checks it on the full suite. If the u1 coverage command exits non-zero only on that threshold with every test passing, record it with this unit's results; it is not a failed test.
- Volume (Standard strategy): 5-8 tests per component across config/log/session/events/llm, Identity, stubs, status, API routes, UI, seed (about 45 total).

## Mocking and stubbing

- Claude: always `FakeLlm` (`src/lib/llm/fake.ts`), selected by `LLM_MODE=fake`; never the real key in tests or CI.
- Status providers and event handlers: register fakes in the test; reset the bus between tests.
- Database: real Postgres for repository/integration tests; the health route's DB check is faked to test 503.
- Time: `vi.useFakeTimers()` / injected clock for the 12 h session expiry and slotDateTime rule.

## Test data

- Factories in `tests/u1/factories.ts` (participant with any profile parts set, approver with a known test password hashed at cost 4 for speed).
- The seed script's data (W5) is tested by `tests/u1/integration/seed.test.ts`; tests never depend on seed order.
