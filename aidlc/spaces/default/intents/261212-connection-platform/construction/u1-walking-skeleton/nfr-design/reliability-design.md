# Reliability Design — u1-walking-skeleton

**Builds on:** `reliability-requirements.md` and `tech-stack-decisions.md` (`construction/u1-walking-skeleton/nfr-requirements/`), the error handling in `functional-spec.md`, and contract C3 in `inception/contract-design/contract-summary.md`.

| Requirement | Design |
|---|---|
| NFR10.1 deploy on merge | Vercel Git integration builds `apps/web` on every push to `master`. The Render service auto-deploys `apps/mcp` on every push to `master`. |
| NFR10.2 post-deploy check | A GitHub Actions job after deploy runs the Playwright smoke against the deployed URL. It calls `/api/health`, loads S1, signs in as the seeded approver and loads S7 (the requirements' NFR10 wording). The deploy is not done until it passes. |
| NFR10.3 undo | Vercel "promote previous deployment"; Render "rollback to previous deploy". Steps are written in the README. |
| NFR10.5 database down | Repository calls are wrapped. A Prisma connection error becomes a typed `ServiceUnavailable`, rendered as "Something went wrong. Try again." with the typed values kept. It is logged at error level. Not retried in the request (fail fast). |
| NFR10.6 handler failure | `EventBus.publish` calls each handler in a try/catch, logs failures with the event name and id, and never rethrows into the publishing request. Handlers are idempotent by entity id, so a later reconcile can safely re-run them. |
| Anthropic errors | `LlmPort` retries once on 429/5xx with 1 s jitter backoff, then throws `LlmUnavailable`. Callers decide the fallback (U2: retryable chat error; U3: rule-based grouping). |
