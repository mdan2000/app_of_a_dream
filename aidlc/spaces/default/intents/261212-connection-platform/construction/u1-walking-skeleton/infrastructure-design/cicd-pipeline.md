# CI/CD Pipeline — u1-walking-skeleton

**Builds on:** `nfr-design/reliability-design.md`, `nfr-design/observability-design.md`, `nfr-design/security-design.md`, the team rules (PR to `master`, squash merge on green CI, deploy on merge, check after deploy), and `infrastructure-specification.md` (one Vercel app).

## Pipeline

1. **PR opened or updated → workflow `ci.yml`** (GitHub Actions, Ubuntu, Node 22, npm cache):
   1. `npm ci`
   2. `gitleaks` scan (secrets)
   3. `npm run lint` (ESLint + Prettier check)
   4. `npm run typecheck` (`tsc --noEmit`, strict)
   5. `prisma migrate deploy` against the Postgres 16 service container
   6. `npm run test:coverage` (Vitest; 80% line floor on core logic, team rule)
   7. `npm run build` then `npm run e2e` (Playwright against the local build and the container database, seeded by `npm run seed` with a CI-only approver from secrets)
   - `npm run verify` runs steps 3-7 locally in the same order.
2. **Merge:** squash merge to `master` only when `ci.yml` is green (branch protection: required check `ci`). No reviewer required (team rule).
3. **Deploy:** Vercel Git integration builds and deploys `master` to production. The Vercel build script runs `prisma migrate deploy` (direct URL) before `next build` **only when `VERCEL_ENV=production`**, so PR preview builds never migrate the live database. Preview deployments get no `DATABASE_URL`/`ANTHROPIC_API_KEY` from Production; they are build checks only.
4. **Post-deploy check → workflow `post-deploy.yml`**, triggered by GitHub's `deployment_status` event that Vercel sends; runs only when `state == success` and the environment is `Production`:
   - Playwright smoke against the production domain (`PROD_URL` repo variable, e.g. `https://<project>.vercel.app`), not the per-deployment URL that Vercel Deployment Protection guards: `/api/health` is 200, `/api/mcp` answers the health tool, S1 loads, sign in as the smoke approver, S7 loads.
   - The smoke approver (`SMOKE_APPROVER_EMAIL` / `SMOKE_APPROVER_PASSWORD`, GitHub secrets) is created once by `npm run seed` against production with those values in env; the seed is idempotent.
   - Read-only against the live database: it signs in and loads screens, and writes nothing except the session.
   - The deploy is done only when this job is green (team rule).

## Stage → Gate

| Stage | Gate | Blocks |
|---|---|---|
| gitleaks, lint, typecheck | Any finding or error | Merge |
| Unit tests + coverage | Failing test or coverage under 80% on core logic | Merge |
| Build + e2e | Build error or failing Playwright test | Merge |
| Post-deploy smoke | Any failure | "Deploy done"; triggers rollback |

## Rollback

- Vercel dashboard → Deployments → previous good deployment → "Promote to Production" (instant, no rebuild). Written as steps in the README.
- Migrations are additive only during the hackathon (new tables/columns, no drops), so the previous build still runs on the newer schema.
- After rollback, revert the PR on `master` so the next deploy does not bring the fault back.

## Secrets in CI/CD

| Secret | Where | Used by |
|---|---|---|
| `SMOKE_APPROVER_EMAIL`, `SMOKE_APPROVER_PASSWORD` | GitHub Actions secrets | post-deploy smoke |
| CI approver (generated per run) | Job env | e2e on the container database |
| `DATABASE_URL`, `DIRECT_URL`, `SESSION_SECRET`, `ANTHROPIC_API_KEY`, `INTERNAL_TOKEN` | Vercel env (Production + Preview) | Runtime and build |

CI never uses the real `ANTHROPIC_API_KEY`: unit and e2e tests use the fake `LlmPort` (team rule), selected by `LLM_MODE=fake`.

## Freeze

Changes stop about 2 hours before the demo (team rule). The demo build is tagged `demo` on `master`.
