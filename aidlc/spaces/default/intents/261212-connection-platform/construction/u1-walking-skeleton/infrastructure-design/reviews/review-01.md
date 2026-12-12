## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-12T11:47:47Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > Pipeline step 3 and Secrets in CI/CD table | The Vercel build command runs `prisma migrate deploy` with the direct URL, and `DATABASE_URL`/`DIRECT_URL`/`ANTHROPIC_API_KEY` are set for "Production + Preview". Every PR preview build therefore migrates the single production Neon database with unreviewed, unmerged migrations, before CI is green and before merge. A bad or abandoned migration changes the live demo database, and the "additive only" rollback assumption can be broken by a PR. | Run migrations only for production builds (for example, skip `prisma migrate deploy` when `VERCEL_ENV` is not `production`), or give Preview its own Neon branch and `DIRECT_URL`. Record this in the spec and README. | New |
| R-02 | Major | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > Pipeline step 4 (post-deploy.yml) | The smoke test hits `deployment_status.target_url`, which is the per-deployment `*.vercel.app` URL. Vercel's default Deployment Protection (Vercel Authentication) is on for Hobby projects and returns 401 for those URLs. The check would fail on the first deploy, and since "deploy done" depends on it, this blocks the team rule. Neither the specification nor the pipeline mentions deployment protection. | Either disable Deployment Protection for production deployments in the Vercel project settings, or have the smoke run against the stable production domain, or use a protection-bypass secret. Write the choice into the infrastructure specification. | New |
| R-03 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/infrastructure-design/cicd-pipeline.md > Secrets in CI/CD; infrastructure-specification.md > Environment Variables | The post-deploy smoke signs in as a "dedicated seeded account" from `SMOKE_APPROVER_*` GitHub secrets. Production seeding only reads `SEED_APPROVER_EMAIL/PASSWORD` from Vercel env, and no step creates the smoke approver in the production database. The smoke sign-in would fail. The CI row also says the approver is "generated per run" while step 7 says it comes "from secrets". | State how the smoke approver is created in production (for example, run the seed with those values once, or reuse the seed approver and mirror its credentials into GitHub secrets). Make the CI approver source consistent. | New |
| R-04 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/infrastructure-design/infrastructure-specification.md > Infrastructure Services (Neon) and cicd-pipeline.md > Rollback | The pooled Neon URL is used through Prisma at runtime, but the spec does not say that it needs the PgBouncer flag (`?pgbouncer=true`). Rollback is described as "Promote to Production" from any earlier deployment, but Hobby instant rollback is limited. | Add the pooled-URL parameters to the environment variables section. Soften or verify the rollback steps on the Hobby plan. | New |
| R-05 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/infrastructure-design/monitoring-design.md > Metrics and cicd-pipeline.md > Post-deploy check | `/api/mcp` is now part of the same deploy and is the path Muse and Dots use, but the post-deploy smoke and health metrics do not exercise it. A broken MCP route would pass the "deploy done" check. | Add a smoke call to the `/api/mcp` health tool, authenticated with `INTERNAL_TOKEN` or the agent credential. | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| none listed for this stage | not run | Cross-references checked by hand. Q1 (MCP inside Vercel) is applied consistently in the specification, monitoring design and traceability. |

### Summary

The design is buildable and the Q1 change is consistently applied. Two Major defects need fixing before the first deploy: preview builds migrating the production database, and the smoke test probably being blocked by Vercel deployment protection. Both are quick fixes, so the review is READY under the two-Major allowance.
