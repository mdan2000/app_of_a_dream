# Monitoring Design — u1-walking-skeleton

**Builds on:** `nfr-design/observability-design.md` and `nfr-design/reliability-design.md`, `functional-design/functional-spec.md`. Free tools only (project cost rule).

## Metrics & KPIs

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| Health status | `GET /api/health` (`SELECT 1`, 2 s timeout) | Any non-200 | App or database down |
| Error lines | `level=error` JSON lines in Vercel runtime logs | More than 5 in 10 min during the demo | Something is failing for users |
| Claude spend | `llm_call` table: `{id, model, inputTokens, outputTokens, ms, createdAt}`, one row per call; `npm run spend` sums cost per model | Over 50% of the 100-200 USD budget | Only paid item (NFR3.4) |
| Claude latency | `llm_call.ms` | p95 over 20 s | Chat feels stuck |

**Spend persisted (fixes review Major 2):** Vercel Hobby keeps runtime logs for a short time and has no free export, so spend is written to the database. Writing the row is best effort: a failed insert is logged and never fails the user's request. The `llm_call` table is owned by u1 (C1 registry) and is kept by the demo reset.

## Alerts

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| Post-deploy check failed | GitHub Actions `post-deploy` job fails | High | GitHub email to the person who merged; team chat by hand |
| Demo-day health | Warm-up script reports non-200 | High | The person running the demo |

No paid paging; the demo is attended.

## SLIs / SLOs

| SLI | SLO target | Measurement window |
|---|---|---|
| Health check success | 100% of post-deploy checks pass before a deploy counts as done | Per deploy |
| Page load (S1-S7) | Under 3 s (NFR7.1) on the demo network | Checked in the Playwright smoke per deploy |
| Claude call success | 95% of calls succeed within the LLM budget | Demo day, from `llm_call` |

## Logs & Tracing

- JSON lines from `packages/log` (`ts, level, event, requestId, ...`) read in Vercel's runtime log view, filtered by `requestId`. Emails masked.
- No distributed tracing: one app, one database. `requestId` is the correlation id across event handlers.
- Dashboard: none. `npm run spend` and the Vercel log view are enough for the demo.
