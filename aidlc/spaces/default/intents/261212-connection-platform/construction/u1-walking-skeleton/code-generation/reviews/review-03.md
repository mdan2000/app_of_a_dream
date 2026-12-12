## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-12T12:34:07Z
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
| R-06 | Minor | tests/u1/unit/lib/request-id.test.ts | No test covers an empty string or an id of exactly 64 characters, so the regex boundaries are unpinned. The code is correct: an empty string is falsy and falls through to a UUID, and a 64-character id matches. | Optionally add boundary tests for '' and a 64-character id. | Unresolved |
| R-07 | Major | .github/workflows/ci.yml > setup-node step (node-version: 22); .github/workflows/post-deploy.yml > setup-node step (node-version: 22) | Both workflows pin Node 22, which ships npm 10. The lock file was made with npm 11, and `npm ci` on npm 10 rejects it because of the optional peer `magicast`. The Install step therefore fails in CI and in the post-deploy smoke job, so no pull request can pass CI and the deploy check cannot run. | Switch both workflows to Node 24 (`node-version: 24`). Confirm `npm ci` passes in CI afterwards. | New |
| R-08 | Minor | Validation run for this pass | The Bash tool was blocked by the workflow hook in this pass, so `npx vitest run --project unit --project dom` and `npx tsc --noEmit` were not run again. The claim that the source matches review-02 rests on the instruction that nothing changed and on review-02's recorded results (118 tests passed, types clean). | Run the unit and dom tests and the type check once after the Node 24 change, and quote the results. | New |

> R-03 Reviewer note: The approve stub still has no budget-cap check and no comment that U4 owns it. The source is unchanged since review-02.

> R-04 Reviewer note: U1's schema.prisma still carries the stub tables for U3 and U4. No note about additive migrations only.

> R-05 Reviewer note: The gitleaks action still needs a license secret if the repository moves to an organization.

> R-06 Reviewer note: There are still no boundary tests for an empty id or a 64-character id. Optional.

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| vitest run --project unit --project dom | NOT RUN (shell blocked by workflow hook) | Review-02 recorded PASS, 17 files, 118 tests. Source is stated as unchanged. |
| tsc --noEmit | NOT RUN (shell blocked by workflow hook) | Review-02 recorded PASS. |
| Read of ci.yml and post-deploy.yml | Both show `node-version: 22` | Confirms the new Major finding. |

### Summary

The source is unchanged from review-02, so R-01 and R-02 stay fixed and R-03 to R-06 stay open as Minor. The one new Major finding is that both workflows use Node 22, so `npm ci` rejects the npm 11 lock file and CI cannot pass until both move to Node 24. With one Major and no Critical, the verdict stays READY, on condition that the Node 24 change is made.
