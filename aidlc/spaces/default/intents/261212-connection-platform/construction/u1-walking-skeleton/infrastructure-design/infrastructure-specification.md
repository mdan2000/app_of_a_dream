# Infrastructure Specification — u1-walking-skeleton

**Builds on:** `nfr-design/` (performance, security, scalability, reliability, observability, logical-components), `inception/domain-design/components.md`, `functional-design/functional-spec.md`, and contracts C1, C6, C7 in `inception/contract-design/contract-summary.md`. Decision Q1 in `infrastructure-design-questions.md`: the MCP service runs inside the Vercel web app.

## Deployment

| Facet | Choice | Rationale |
|---|---|---|
| Compute model | Serverless: one Next.js app (`apps/web`) on Vercel Hobby. Screens, `/api/*` routes and the MCP endpoint `/api/mcp` (Streamable HTTP, stateless mode) all deploy together | Free; one deploy; nothing sleeps (Q1). Replaces the separate Render service in `logical-components.md` |
| Networking | Public HTTPS only (Vercel edge). No VPC. Neon reached over TLS from Vercel functions | Free tiers offer no private networking; the data is simulated |
| Storage | Neon Postgres (free), one project, one `main` branch database | All state lives in Postgres (scalability-design) |
| Environments | One demo environment (team rule). Local development uses a Neon dev branch or a local Postgres via Docker; CI uses a Postgres service container | Team rule: one environment |
| IaC approach | No IaC tool. Vercel project settings and `vercel.json`; Prisma migrations in the repo; settings written down in the README | Free tiers; one environment; the hackathon timebox |
| Sizing | Vercel functions: Node runtime, 1 GB memory default, `maxDuration` 60 s on routes that call Claude (Hobby limit; check the current Vercel docs during setup), 10 s elsewhere | Fits the LLM budget below |
| Region | Vercel functions in `fra1`; Neon in `aws-eu-central-1` (Frankfurt) | Users are in Spain; keeps app and database close together |

**LLM time budget (fixes review Major 1):** `LlmPort` total budget = 2 attempts × 20 s + 1 s backoff = 41 s. It stays under the 60 s `maxDuration` on Claude-calling routes, so `LlmTimeout` / `LlmUnavailable` always reach the caller before Vercel stops the function. If the Hobby limit turns out lower, `LlmPort` reads `LLM_TOTAL_BUDGET_MS` and shortens the per-attempt timeout to fit.

## Infrastructure Services

| Service | Role | Configuration | Notes |
|---|---|---|---|
| Neon Postgres | database | Free plan (0.5 GB storage, scale-to-zero). Pooled URL `DATABASE_URL` for runtime; direct URL `DIRECT_URL` for migrations | First query after idle can add about 1 s while Neon wakes; warm-up script covers the demo |
| Vercel | compute, CDN, DNS | Hobby plan; Git integration on `master`; default `*.vercel.app` domain | Preview deploys on PRs are kept (free) |
| Anthropic API | external LLM | `ANTHROPIC_API_KEY`; models `claude-opus-5-5` (grouping) and `claude-sonnet-5-5` (chat, extraction) | Only paid item; paid from the 100-200 USD team budget |
| GitHub Actions | CI | Free minutes for the repo | Runs verify and the post-deploy check |

No cache, queue or search service: the in-process event bus and Postgres cover the demo scale (NFR3.1).

## Shared Infrastructure

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| Neon database and Prisma schema | u1-walking-skeleton (schema, migrations, table registry C1) | u2-u7 | Each unit writes only its own tables (C1); migrations reviewed in PRs |
| Vercel project and env settings | u1-walking-skeleton | u2-u7 | Team members with Vercel access; secrets never in the repo |
| `ANTHROPIC_API_KEY` | u1-walking-skeleton (LlmPort) | u2, u3, u6 | Used only through `packages/llm` |
| `INTERNAL_TOKEN` | u1-walking-skeleton | u6 (agent gateway, C6) | Constant-time compare; same app now, kept so the boundary stays explicit |
| `/api/mcp` route | u6-agent-gateway | Muse/Dots agents | U1 ships the route with a health tool only; U6 adds the C7 tools |

## Environment Variables

| Variable | Used by | Source |
|---|---|---|
| `DATABASE_URL`, `DIRECT_URL` | Prisma | Vercel env, `.env.local` |
| `SESSION_SECRET` | sessions | Vercel env, `.env.local` |
| `ANTHROPIC_API_KEY` | LlmPort | Vercel env, `.env.local` (fakes in tests) |
| `INTERNAL_TOKEN` | C6 internal route | Vercel env, `.env.local` |
| `SEED_APPROVER_EMAIL`, `SEED_APPROVER_PASSWORD` | seed script only (not runtime) | Vercel env, GitHub Actions secret |
| `LLM_TOTAL_BUDGET_MS` (optional) | LlmPort | Vercel env |

`packages/config` checks only the variables the running process needs (runtime vs seed script), which answers the review's minor note on over-shared secrets.
