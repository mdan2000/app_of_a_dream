# Setup

The connection platform is one Next.js app (App Router, TypeScript strict) deployed on Vercel
with a Neon Postgres database. The MCP endpoint for Muse/Dots runs inside the same app at
`/api/mcp`.

## Local setup

Prerequisites: Node 22+, npm, Docker (for the test database).

```bash
npm install                      # also runs `prisma generate`
cp .env.example .env.local       # runtime values (never commit a filled-in copy)
cp .env.example .env.test        # test values: TEST_DATABASE_URL, SESSION_SECRET
docker compose -f docker-compose.test.yml up -d   # Postgres 16 on port 5433
```

For local development, point `DATABASE_URL` and `DIRECT_URL` in `.env.local` at a Neon dev
branch or at a local Postgres, then:

```bash
npx prisma migrate deploy
npm run seed        # needs SEED_APPROVER_EMAIL and SEED_APPROVER_PASSWORD
npm run dev
```

Set `LLM_MODE=fake` to run without a Claude key (tests and CI always do).

## Commands

| Command                                                       | What it does                                                                        |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `npm run lint` / `npm run format:check` / `npm run typecheck` | ESLint, Prettier check, `tsc --noEmit`                                              |
| `npx vitest run tests/u1`                                     | This unit's tests (unit, DOM and integration projects)                              |
| `npx vitest run --project unit --project dom`                 | Tests that need no database                                                         |
| `npm run test:coverage`                                       | All tests with the 80% line floor on `src/lib`, `src/modules`, `src/stubs`          |
| `npm run e2e`                                                 | Playwright skeleton journey against `next start` on port 3100 and the test database |
| `npm run verify`                                              | lint, format check, typecheck, coverage, build, e2e (same order as CI)              |
| `npm run seed`                                                | Idempotent skeleton seed (approver, 4 venues at 0 EUR, 5 Madrid simulated people)   |
| `npm run spend`                                               | Claude tokens and estimated cost per model from the `llm_call` table                |
| `npm run warm-up -- https://<project>.vercel.app`             | Calls `/api/health` and `/api/mcp` before the demo                                  |

## Environment variables

| Variable                                          | Used by                                                                                                         | Where                              |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `DATABASE_URL`                                    | runtime (Neon pooled URL)                                                                                       | Vercel env, `.env.local`           |
| `DIRECT_URL`                                      | migrations (Neon direct URL)                                                                                    | Vercel env, `.env.local`           |
| `SESSION_SECRET`                                  | signed session cookie, 32+ characters                                                                           | Vercel env, `.env.local`           |
| `ANTHROPIC_API_KEY`                               | LlmPort (not needed with `LLM_MODE=fake`)                                                                       | Vercel env, `.env.local`           |
| `LLM_MODE`                                        | `real` or `fake`                                                                                                | `fake` in tests and CI             |
| `LLM_TOTAL_BUDGET_MS`                             | optional, default 41000 (must stay under the 60 s `maxDuration`)                                                | Vercel env                         |
| `INTERNAL_TOKEN`                                  | C6 internal route                                                                                               | Vercel env, `.env.local`           |
| `MATCHING_ROUND_THRESHOLD`                        | optional, default 6: complete, ungrouped people in a city that start a round                                    | Vercel env                         |
| `AGENT_GATEWAY_ENABLED`                           | optional, default on; `false` hides Muse/Dots on S2 and switches off the MCP agent tools (see `docs/agents.md`) | Vercel env                         |
| `APP_ORIGIN`                                      | optional; expected `Origin` for the CSRF check (defaults to the request origin)                                 | Vercel env                         |
| `SEED_APPROVER_EMAIL`, `SEED_APPROVER_PASSWORD`   | seed script only                                                                                                | your shell when seeding            |
| `SMOKE_APPROVER_EMAIL`, `SMOKE_APPROVER_PASSWORD` | seed (optional) and the post-deploy smoke                                                                       | GitHub Actions secrets             |
| `TEST_DATABASE_URL`                               | tests and e2e                                                                                                   | `.env.test`, CI                    |
| `PROD_URL`                                        | post-deploy smoke, warm-up                                                                                      | GitHub Actions repository variable |

The app checks only what the running process needs and fails fast naming any missing
variable. Secrets live only in the Vercel and GitHub settings and in git-ignored `.env*` files.

## One-time Vercel and Neon setup

1. **Neon** (free plan): create a project in `aws-eu-central-1` (Frankfurt). Copy the pooled
   connection string to `DATABASE_URL` and the direct one to `DIRECT_URL`.
2. **Vercel** (Hobby): import the GitHub repository; the framework is Next.js. `vercel.json`
   sets the build command (`npm run vercel-build`), region `fra1` and `maxDuration` per route.
   Add the environment variables above for Production. Preview deployments get no
   `DATABASE_URL`/`ANTHROPIC_API_KEY` from Production: they are build checks only.
3. The build runs `prisma migrate deploy` only when `VERCEL_ENV=production`
   (`scripts/vercel-build.sh`), so preview builds never migrate the live database.
4. Seed production once (from your machine, with the production `DATABASE_URL` and the
   seed/smoke values in your shell): `npm run seed`.
5. **GitHub**: add the repository variable `PROD_URL` (the production domain, for example
   `https://<project>.vercel.app`) and the secrets `SMOKE_APPROVER_EMAIL` and
   `SMOKE_APPROVER_PASSWORD`. Protect `master` with the required check `ci`.

## CI/CD

- `.github/workflows/ci.yml` on every pull request: gitleaks, lint, format check, typecheck,
  migrations on a Postgres 16 service, tests with coverage, build, Playwright e2e with
  `LLM_MODE=fake`. Squash-merge to `master` when it is green.
- Vercel deploys `master` to production on merge.
- `.github/workflows/post-deploy.yml` runs on Vercel's `deployment_status` event for a
  successful Production deployment: `/api/health`, the MCP `health` tool, S1, and the approver
  sign-in to S7 against `PROD_URL`. A deploy is done only when this job is green.

## Rollback

1. Vercel dashboard -> Deployments -> the previous good deployment -> **Promote to
   Production** (instant, no rebuild).
2. Migrations are additive during the hackathon, so the previous build runs on the newer schema.
3. Revert the faulty pull request on `master` so the next deploy does not bring the fault back.

## Free-tier limits to keep in mind

- **Vercel Hobby**: function `maxDuration` up to 60 s (check the current Vercel docs); runtime
  logs are kept only briefly, which is why Claude spend is stored in `llm_call`.
- **Neon free**: 0.5 GB storage and scale-to-zero (the first query after idle can take about
  1 s; run `npm run warm-up` 5 minutes before the demo).
- **GitHub Actions**: free minutes for the repository.
- The only paid item is Claude usage. Any other paid tier needs the team's go-ahead first.

## Replacing a skeleton stub

All wiring lives in `src/stubs/register.ts`. Each later unit edits only its own lines there:

- **U3 Matching** (done): `src/modules/matching/` replaced `RoundStub`. `buildServices` wires
  the round service, the C3 handlers (`profile.completed`, `member.released`,
  `meeting.cancelled`, `meeting.approved`) and the pool `StatusProvider` (waiting /
  not_this_round). Tables `matching_round` and `pool_entry` came with the additive migration
  `20261212140000_u3_matching`. U3 also ships a temporary `src/stubs/venue-lookup-stub.ts`
  (C4 `VenueLookup` over `venue`) that U4 replaces in place. Any route that completes a profile
  runs the city's round inline, so it needs `maxDuration = 60`.
- **U4 Meetings**: replace `TicketStub` (the `group.formed` handler, approve, invitations and
  the `invited` status provider) and the S7 `ticketList` slot in `src/slots/approver/`.
- **U2 ProfileAgent**: replace the S3 stub page `src/app/chat/page.tsx` and the S5 `profile`
  and `channel` slots in `src/slots/me/`.
- **U6 AgentGateway**: add the C7 tools to `src/app/api/mcp/route.ts`, fill
  `src/app/internal/agent-invitations/route.ts` and the S2 `agentOptions` slot.

Shared types live in `src/contracts/` (C1-C10); units import from there, never from each
other's folders. The table registry is `src/contracts/tables.ts`.

## U5 local demo

Use Node 22.12+ and a running local Docker engine with Compose v2 or later.
From a fresh checkout, run these commands from the repository root.

```bash
npm ci
npm run demo:reset recorded
npm run demo:dev
```

Open [the local app](http://127.0.0.1:3055). Use a separate browser profile for the approver
(`approver@example.com` / `local-demo-only`). Session keys rotate on server restart.
No environment file or cloud database is required. The first reset may download Postgres 16.
Subsequent resets work while the app runs. Finish any active round first and sign in again after reset.

- `npm run demo:preview live` or `npm run demo:preview recorded` prints counts, exclusions, defaults
  and availability without Docker, database writes or model calls.
- `npm run demo:reset live` loads 114 simulated profiles from the 200 survey responses
  (Madrid 48, Barcelona 28, Valencia 22, Sevilla 16) and four fictional venues per city at €0/5/10/20.
- `npm run demo:reset recorded` adds six Madrid peers from the founder scenario.
- `docker compose -p connection-demo -f docker-compose.demo.yml stop` stops the demo database.

The reset command pins both Prisma URLs to `app_demo` on 127.0.0.1 port 5434 and applies migrations.
It replaces participants (including anyone who signed in), conversations, agent links and outbox,
venues, matches, tickets and invitations in one transaction. It keeps spend history and approver
accounts and restores the local demo login. The regular seed and test database are independent.

### Rehearse the recorded demo

Sign in as Alex with a new email. During chat, choose Madrid and explain that you recently moved
there, run a B2B SaaS startup, want help raising your first round and can offer product and AI
automation advice. Choose a small group (3–5), weekday evenings and €30. Complete the profile
before running any manual rounds. The existing matching engine starts a Madrid round. In the
approver window, choose a venue within the group budget and approve. Check Alex's invitation.

The demo server defaults to deterministic chat and rule-based matching. For Claude, export
`ANTHROPIC_API_KEY` and explicitly run `LLM_MODE=real npm run demo:dev` (paid API calls).
Group size preferences and specific introductions are never guaranteed.

### Import rules

The importer reads only the kit's JSON survey responses. Inspect one participant with
`npm run demo:preview live R031` or `npm run demo:preview recorded founder-sofia`.
The interests field includes the current role, sector, professional challenge, goals,
desired connections, preferred introductions, career history and recent changes.
These are survey answers for kit profiles and fictional stories for the six extra peers.
The model receives this context for grouping. Offline rule-based grouping still uses
availability and budget, so it cannot demonstrate semantic fit. Contributions and mentoring topics form the help field. No relationship
data is loaded. P18 maps no/company-only to €0 and the three paid bands to €10/20/35.
P15 comfort 1–2, 3 and 4–5 map to small, medium and large. P16 monthly hours 0–2, 3–6
and 7+ give one, two and three slots respectively. Within each city, sorted kit IDs take
consecutive slots cyclically across all six options to avoid uncovered mornings.
Invalid budget, comfort and hours default to €0, 3 and one slot. Missing names use the kit ID.
Empty interests and help use generic Spanish text. The report counts substitutions by field.

### Evaluate encounters with the demo agents

```bash
npm run demo:agents live
npm run demo:agents recorded
npm run demo:agents recorded founder-sofia
```

Each command explicitly runs a deterministic local simulation for all 114 kit agents in
`live` or all 120 agents in `recorded`. It prints totals and a trace per person with the
proposed city, time slot, price per person, format, objective, group size, and the other
seats' interests and contributions. The optional ID shows only the chosen founder’s trace after the totals and appends their fictional
private memory in a separate terminal section. Kit memories are private and unavailable via
the CLI. Agents join the source rows by the importer’s stable IDs.

City, assigned demo slots and budget are hard limits. Two fictional peers also rule out
pitch sessions. A preferred format can make a larger group acceptable. The evaluator maps
selected kit answers to broad topic categories using Spanish keywords and uses authored
preferences for the founders. These are demo heuristics. Missing survey answers remain
unknown. An encounter needs a relevant objective, at least one peer who can help with
something the agent seeks, and at least one peer interested in something the agent offers.

The script uses two fictional agendas per city. The Madrid workshop includes a seat with
Alex's stated interests and contributions from the recorded rehearsal. Each rejection may
revalidate one complete local alternative with a demo slot, €0 price and workshop format.
Only a passing alternative becomes a counterproposal. Attendees and time slots are
simulation inputs. Candidate status and counterproposals leave approval pending and create
no attendance commitments. The CLI works offline without credentials or Docker. It does
not send messages, write to the database, run matching, or add memory to reset, preview,
persisted profiles or matching prompts.
