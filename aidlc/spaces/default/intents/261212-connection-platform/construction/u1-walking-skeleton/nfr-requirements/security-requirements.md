# Security Requirements — u1-walking-skeleton

**Builds on:** rules BR1.5-BR1.7, BR1.11 in `rules.md` and the sessions workflow W7 in `functional-spec.md` (`construction/u1-walking-skeleton/functional-design/`), NFR4-NFR6 in `inception/requirements-analysis/requirements.md`, and contracts C1, C2, C6, C8 in `inception/contract-design/contract-summary.md`.

| ID | Requirement | Check |
|---|---|---|
| NFR4.1 | The session signing key, `DATABASE_URL`, `ANTHROPIC_API_KEY`, `INTERNAL_TOKEN` and seed approver password come only from environment variables. | Unit test: the app refuses to start and names the missing variable |
| NFR4.2 | The repository holds only `.env.example` with placeholder names; `.env*` files are git-ignored. | CI secret scan (gitleaks) passes on every PR |
| NFR4.3 | Approver passwords are stored only as bcrypt hashes and are never logged or returned by any API. | Unit test on the seed and sign-in; log assertion |
| NFR4.4 | Session cookie: signed, HTTP-only, `Secure` in production, `SameSite=Lax`, max 12 h; a tampered cookie means signed out. | Unit tests for tampered and expired cookies |
| NFR4.5 | Every approver route calls `requireApprover`; a participant session gets 403 with no data. | Route tests for each approver route |
| NFR4.6 | All inputs at the boundary (sign-in form, `updateProfile` patch, API bodies) are validated by schema (zod); invalid input gives 400 naming the field. | Unit tests with invalid inputs |
| NFR4.7 | The internal web↔MCP calls carry `X-Internal-Token`, compared in constant time. | Unit test with wrong and missing token |
| NFR5.1 | Simulated people carry `isSimulated = true`; logs never contain full emails (masked as `a***@domain`). | Log redaction unit test |
| NFR6.1 | `LlmPort` keeps system instructions separate from user or agent text; that text is passed only as message content, never merged into the system prompt. | Unit test on the prompt builder |

## Threats Considered

- **Impersonating a participant:** email-only sign-in lets anyone resume a participant by email. This is accepted for the demo (requirements Q5). It exposes only simulated data and the team's own test profiles.
- **Approver takeover:** blocked by the password plus the role check on every approver route (NFR4.4, NFR4.5).
- **Leaked keys:** env-only secrets and a secret scan in CI (NFR4.1, NFR4.2).
- **Prompt injection through agent text:** separated in `LlmPort` (NFR6.1); U6 adds its own checks.
