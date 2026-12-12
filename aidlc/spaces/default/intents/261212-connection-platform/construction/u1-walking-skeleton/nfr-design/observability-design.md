# Observability Design — u1-walking-skeleton

**Builds on:** `observability-requirements.md` and `tech-stack-decisions.md` (`construction/u1-walking-skeleton/nfr-requirements/`), `functional-spec.md`, and contracts C3 and C9 in `inception/contract-design/contract-summary.md`.

| Requirement | Design |
|---|---|
| NFR9.1 structured logs | `packages/log` writes one JSON line per event: `{ts, level, event, requestId, participantId?, role?, detail}`. Each request generates a `requestId`, which is passed through event handlers as a correlation id. Logs are read in the Vercel and Render log views. |
| NFR3.4 Claude spend | `LlmPort` logs `{event: "llm.call", model, inputTokens, outputTokens, ms}` per call. `npm run spend` totals tokens per model from exported logs, so the team can compare spend with the 100-200 USD budget. |
| NFR9.2 health | `GET /api/health` runs `SELECT 1` with a 2 s timeout: 200 `{status:"ok"}` or 503 `{status:"degraded"}`. |
| NFR9.3 metrics | Health metric: the health endpoint status, polled by the post-deploy job. Error-rate metric: count of `level=error` lines per deploy, read from the log views during the demo. No paid monitoring. |
| NFR9.4 verify | `npm run verify` = `tsc --noEmit` + `eslint` + `vitest run --coverage` (80% line floor on `packages/*` and Identity) + `playwright test` against a locally started app with a test database. |
| NFR8.1 accessibility checks | The Playwright smoke asserts every input has a label, checks Tab order on S1, and checks the `lang` attribute switches with EN/ES. |
