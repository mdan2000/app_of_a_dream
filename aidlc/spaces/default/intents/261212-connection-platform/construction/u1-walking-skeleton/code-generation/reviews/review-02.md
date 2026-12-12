## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-12T12:32:43Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Minor | src/lib/session.ts > readCookie | `decodeURIComponent` runs on the raw session cookie value. A cookie with a malformed percent sequence (for example `session=%E0%A4%A`) throws a URIError. Inside `withRequest` this becomes a 500 `internal` response and an error log, not a 401. Only the sender's own request is affected, so it is not a security hole, but it is noisy. | Wrap the decode in try/catch and return null on failure. Add one unit test. | Resolved (reviewer) |
| R-02 | Minor | src/lib/http.ts > withRequest (x-request-id) | A client-supplied `x-request-id` is trusted as is. It has no length or character limit and is written into every log line and echoed in the response header. This allows log pollution and a very large log line. | Accept the header only when it matches a short pattern (for example `^[A-Za-z0-9-]{1,64}$`). Otherwise generate a UUID. | Resolved (reviewer) |
| R-03 | Minor | src/stubs/ticket-stub.ts > TicketStub.approve | The approve stub checks that the venue is in the ticket's city. It does not check `pricePerPerson <= ticket.budgetCap`, although C4 and the approver UI list only venues within the cap. A direct POST can approve a venue above the group's cap. U1 only seeds 0 EUR venues, so it cannot happen in the skeleton. | Add the price check now, or add a comment that U4 owns it, so U4 builds it when it replaces the stub. | Unresolved |
| R-04 | Minor | prisma/schema.prisma > MatchGroup, MeetingTicket, Invitation, Venue | U1 creates stub tables and columns that C1 assigns to U3 and U4 (`match_group`, `meeting_ticket`, `invitation`, `venue`). U3 and U4 will have to edit U1's `schema.prisma` and add `ALTER` migrations. All units share this one file, so parallel PRs may conflict on it. This is a known cost of a walking skeleton with a shared schema. `src/stubs/register.ts` already isolates the swap points. | Note in `docs/SETUP.md` or the PR description that U3 and U4 extend these four models with additive migrations only. Each unit keeps its Prisma model edits in its own block. | Unresolved |
| R-05 | Minor | .github/workflows/ci.yml > Secret scan (gitleaks) | `gitleaks/gitleaks-action@v2` needs a `GITLEAKS_LICENSE` secret when the repository is owned by an organization. On a personal repository it runs as is. If the repo moves to an org, the first CI run fails before lint and tests. | Confirm the repository owner. If it is an org, add the license secret or replace the step with the free `gitleaks` binary run. | Unresolved |
| R-06 | Minor | tests/u1/unit/lib/request-id.test.ts | No test covers an empty string or an id of exactly 64 characters, so the regex boundaries are unpinned. The code is correct: an empty string is falsy and falls through to a UUID, and a 64-character id matches. | Optionally add boundary tests for '' and a 64-character id. | New |

> R-01 Reviewer note: src/lib/session.ts:75-90 wraps decodeURIComponent in try/catch and returns null (signed out) on a malformed percent sequence. Tests at tests/u1/unit/lib/session.test.ts:72-80 cover the malformed and well-formed cases.

> R-02 Reviewer note: src/lib/http.ts:30-35 accepts a client x-request-id only if it matches /^[A-Za-z0-9_-]{1,64}$/ and otherwise uses randomUUID. The wrapper at http.ts:70 uses it. JS `$` without the m flag does not match before a trailing newline, so CR/LF injection is rejected. tests/u1/unit/lib/request-id.test.ts covers valid, null, over-length and CRLF input.

> R-03 Reviewer note: Not touched by this change; open as previously reported.

> R-04 Reviewer note: Not touched by this change; open as previously reported.

> R-05 Reviewer note: Not touched by this change; open as previously reported.

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| vitest run --project unit --project dom | PASS: 17 files, 118 tests | The fixes introduce no regression. |
| tsc --noEmit | PASS (no output) | Types are clean. |
| eslint . | PASS (no output) | Lint is clean. |

### Summary

Both fixes are correct and narrowly scoped: bad cookie encoding now reads as signed out, and unsafe client request ids are replaced by a UUID. The tests, type check and lint all pass, and no regression was found. R-03 to R-05 remain open as Minor, so the verdict is READY.
