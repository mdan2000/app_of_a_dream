## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-12T12:22:17Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Minor | src/lib/session.ts > readCookie | `decodeURIComponent` runs on the raw session cookie value. A cookie with a malformed percent sequence (for example `session=%E0%A4%A`) throws a URIError. Inside `withRequest` this becomes a 500 `internal` response and an error log, not a 401. Only the sender's own request is affected, so it is not a security hole, but it is noisy. | Wrap the decode in try/catch and return null on failure. Add one unit test. | New |
| R-02 | Minor | src/lib/http.ts > withRequest (x-request-id) | A client-supplied `x-request-id` is trusted as is. It has no length or character limit and is written into every log line and echoed in the response header. This allows log pollution and a very large log line. | Accept the header only when it matches a short pattern (for example `^[A-Za-z0-9-]{1,64}$`). Otherwise generate a UUID. | New |
| R-03 | Minor | src/stubs/ticket-stub.ts > TicketStub.approve | The approve stub checks that the venue is in the ticket's city. It does not check `pricePerPerson <= ticket.budgetCap`, although C4 and the approver UI list only venues within the cap. A direct POST can approve a venue above the group's cap. U1 only seeds 0 EUR venues, so it cannot happen in the skeleton. | Add the price check now, or add a comment that U4 owns it, so U4 builds it when it replaces the stub. | New |
| R-04 | Minor | prisma/schema.prisma > MatchGroup, MeetingTicket, Invitation, Venue | U1 creates stub tables and columns that C1 assigns to U3 and U4 (`match_group`, `meeting_ticket`, `invitation`, `venue`). U3 and U4 will have to edit U1's `schema.prisma` and add `ALTER` migrations. All units share this one file, so parallel PRs may conflict on it. This is a known cost of a walking skeleton with a shared schema. `src/stubs/register.ts` already isolates the swap points. | Note in `docs/SETUP.md` or the PR description that U3 and U4 extend these four models with additive migrations only. Each unit keeps its Prisma model edits in its own block. | New |
| R-05 | Minor | .github/workflows/ci.yml > Secret scan (gitleaks) | `gitleaks/gitleaks-action@v2` needs a `GITLEAKS_LICENSE` secret when the repository is owned by an organization. On a personal repository it runs as is. If the repo moves to an org, the first CI run fails before lint and tests. | Confirm the repository owner. If it is an org, add the license secret or replace the step with the free `gitleaks` binary run. | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| `npx tsc --noEmit` | PASS (no output) | Strict TypeScript is clean. |
| `npx eslint .` | PASS (no output) | Lint is clean, so the CI lint step should pass. |
| `npx prettier --check .` | PASS | The format step should pass. |
| `npx vitest run --project unit --project dom` | PASS: 16 files, 112 tests | Matches the code summary. The Identity, stubs and API suites also run on in-memory stores, so behaviour is covered without Postgres. |
| Integration and Playwright | Not run here (no Postgres, known) | Judged by reading. See the notes below. |

**Judgement of the tests and CI that could not run.**
- CI order: `npm ci`, lint, format, typecheck, `migrate deploy`, `test:coverage`, build, then e2e. This is coherent.
- The Postgres service is on port 5433 and `TEST_DATABASE_URL` points to it. The vitest globalSetup resets and migrates the database.
- Per-test truncation only touches tables that exist, and it handles `llm_call`.
- The Playwright `webServer` runs `next start` with `LLM_MODE=fake` and `APP_ORIGIN=http://localhost:3100`, which matches the CSRF Origin check.
- The Secure cookie that `NODE_ENV=production` sets is accepted by Chromium on `http://localhost`.
- The journey data lines up: the seed gives 5 Madrid simulated people sharing `weekday_evening` with budget 10 and a 0 EUR venue. The journey picks that slot and a budget of 15, so the group forms with cap 10 and the venue select has a choice at index 1.
- The `approver.approve` label is "Approve", which matches the button lookup.

**Security spot-check (no defects found).**
- The session is an HMAC-SHA256 cookie checked with `timingSafeEqual`. It is HttpOnly and SameSite=Lax, and Secure in production. It has a 12 h issuedAt check, and the secret must be 32 or more characters.
- CSRF requires a same-origin `Origin` header on every non-GET route. The only exemptions are the token-protected internal route and the MCP route, which has no browser caller.
- Approver sign-in gives the same refusal for an unknown email and a wrong password. Both do equal bcrypt work, using a dummy hash.
- The internal token is compared in constant time after hashing both sides.
- Every approver route calls `requireApprover`. The participant routes take the id from the session, never from the body. Another participant's invitation returns 404.
- The profile PATCH schema is `.strict()`, so a participant cannot set `profileStatus` or `isSimulated`.
- Secrets come from the environment only. `.env*` is git-ignored except `.env.example`, which holds placeholders. The logger drops secret-like keys and masks emails.

**Contract check against `contract-summary.md`.**
- C1: the table registry lists every table in children-before-parents order and adds `llm_call`.
- C2: `IdentityPort` matches the contract shape.
- C3: the event payloads match.
- C4: the `Venue` and `VenueLookup` types match.
- C8: the routes and bodies match, including the `approved` and `already_approved` values.
- C9: `LlmPort` matches, with additive changes only (optional `timeoutMs`, an extra `LlmUnavailable`).
- C10: the slot files exist at the named paths.
- Later units swap their stubs through `src/stubs/register.ts` and the slot files.
- Nothing found here blocks U2-U7 from building in parallel.

### Summary

I found no Critical or Major defects. Typecheck, lint, format and the 112 database-free tests pass, and the CI workflow and journey data line up on reading. Security basics (signed cookie, Origin check, approver and owner scoping, constant-time token and bcrypt work, no hardcoded secrets) hold. The shared contracts are implemented as written. The five Minor items are cheap hardening and housekeeping and do not block the skeleton or the parallel units.
