# Logical Components — u1-walking-skeleton

**Builds on:** `tech-stack-decisions.md` and the other files in `construction/u1-walking-skeleton/nfr-requirements/`, `functional-spec.md`, and contracts C1, C3, C6, C9 in `inception/contract-design/contract-summary.md`.

| Component | Deployable | Failure domain | Blast radius if it fails | NFR patterns applied |
|---|---|---|---|---|
| `apps/web` (screens + `/api/*`) | Vercel | Per function instance | Users see the error screen; other instances keep serving | Validation, session guard, fail-fast DB errors |
| `apps/mcp` | Render | Single instance | Muse/Dots connect fails; the rest of the app works (fallback to our agent) | Internal token, warm-up |
| Postgres | Neon | Shared by both apps | Whole app degraded; health reports `degraded` | Pooled URL, health check |
| `packages/llm` (LlmPort) | Inside both apps | Per call | One chat message or grouping falls back | 20 s timeout, one retry, spend logging |
| `packages/events` (event bus) | Inside web | Per request | One handler's work is missed; reconcile recovers | Isolated handlers, idempotency |
| `packages/config` | Inside both apps | Start-up | App does not start (fail fast, named variable) | Env-only secrets |
| `packages/log` | Inside both apps | None | n/a | Masking, correlation id |

**Shared resources:** the Postgres database, `ANTHROPIC_API_KEY` (shared budget across both apps), `INTERNAL_TOKEN`.
