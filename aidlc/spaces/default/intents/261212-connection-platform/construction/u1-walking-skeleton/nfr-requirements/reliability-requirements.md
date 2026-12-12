# Reliability Requirements — u1-walking-skeleton

**Builds on:** the error handling in `functional-spec.md` and rules in `rules.md` (`construction/u1-walking-skeleton/functional-design/`), NFR10 in `inception/requirements-analysis/requirements.md`, and contract C3 (events) in `inception/contract-design/contract-summary.md`.

| ID | Requirement | Check |
|---|---|---|
| NFR10.1 | Every merge to `master` deploys the web app to Vercel automatically. | Vercel Git integration on `master` |
| NFR10.2 | After each deploy, a quick check calls `GET /api/health` (database reachable) and loads S1. A deploy is not done until both pass. | Post-deploy smoke step |
| NFR10.3 | Undo means redeploying the last good build (Vercel "promote previous deployment"). | Documented in the README |
| NFR10.5 | When the database is unreachable, sign-in shows "Something went wrong. Try again.", keeps the typed values and logs the error. | Unit test with the repository failing |
| NFR10.6 | An event handler that throws is logged and never fails the request that published the event; the next round's reconcile recovers (C3). | Unit test on the event bus |
