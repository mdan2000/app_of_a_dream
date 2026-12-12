# Observability Requirements — u1-walking-skeleton

**Builds on:** `functional-spec.md` and `rules.md` (`construction/u1-walking-skeleton/functional-design/`), NFR3, NFR5, NFR8 and NFR9 in `inception/requirements-analysis/requirements.md`, and contracts C3 and C9 in `inception/contract-design/contract-summary.md`.

| ID | Requirement | Check |
|---|---|---|
| NFR9.1 | Structured JSON logs (level, event, ids) for sign-in, profile completion, every published event, and every handler error. | Unit test asserts log calls |
| NFR3.4 | `LlmPort` logs each call's model, input tokens, output tokens and duration, so Claude spend against the 100-200 USD budget can be totalled. | Unit test with a fake model |
| NFR9.2 | `GET /api/health` reports database reachability (`ok` or `degraded`), for the post-deploy check. | Route test |
| NFR9.3 | Health metric: the health endpoint's status. Error-rate metric: count of `level=error` logs per deploy, read in the Vercel and Render logs. | Demo checklist |
| NFR9.4 | `npm run verify` runs typecheck, lint, Vitest with an 80% line-coverage floor on core logic (`packages/*`, Identity, the event bus), and the Playwright smoke. It is used locally and in CI. | CI job |
| NFR8.1 | S1 and the shells meet the best-effort checks: labels, keyboard reachability, visible focus, `lang` attribute. | Playwright check for labels and focus |
