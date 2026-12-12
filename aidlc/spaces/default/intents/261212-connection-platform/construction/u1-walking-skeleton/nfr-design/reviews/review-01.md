## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-12T11:44:20Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/nfr-design/performance-design.md > NFR2.1 LLM timeout, together with reliability-design.md > Anthropic errors | The LLM call times out at 20 s and then retries once after a 1 s backoff. That is a worst case of about 41 s, but route handlers that call it have a function `maxDuration` of 30 s. Vercel would kill the function before `LlmTimeout` or `LlmUnavailable` is thrown. The user then gets a platform timeout, not the retryable chat error the requirement promises. | Make the total LlmPort budget fit inside `maxDuration`. For example, give each attempt a 12 s timeout and keep the total at or below 25 s, or drop the retry on timeout and retry only on 429/5xx. Write the budget into the design. | New |
| R-02 | Major | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/nfr-design/observability-design.md > NFR3.4 Claude spend | Claude spend is the only paid item, and the plan to track it is `npm run spend` over "exported logs" from the Vercel and Render log views. Free-tier log retention is short, and Hobby has no free log export. Token counts could be gone before anyone totals them against the 100-200 USD budget. | Persist one `LlmCall` row per call in Postgres (model, tokens, ms, timestamp) and total from there. Alternatively, say how logs will be exported and kept. | New |
| R-03 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/nfr-design/security-design.md > Authentication and Sessions, Session cookie | The cookie has a fixed 12 h max age. W7 in the functional spec says the session also ends when the browser closes. A persistent cookie on a shared demo laptop outlives the browser. | Issue it as a session cookie with no Max-Age and enforce the 12 h limit through `issuedAt`. | New |
| R-04 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/nfr-design/reliability-design.md > NFR10.6 handler failure | The design says handlers are idempotent by entity id and that a "later reconcile" recovers a failed handler. It gives no mechanism, such as a unique constraint on group or ticket per trigger. The skeleton has no reconcile, so a failed `profile.completed` handler leaves the journey stuck. Concurrent sign-ups can also place the same 5 seeded people in several groups. | State the idempotency mechanism (unique keys on group and ticket creation). For the skeleton, give a manual re-run path, such as a seed or admin re-publish command. | New |
| R-05 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/nfr-design/security-design.md > Secrets | `packages/config` requires all six variables at start-up in both apps. That forces `SESSION_SECRET` and the seed approver password onto the MCP service, and `INTERNAL_TOKEN` onto everything. It also gives each app more secrets than it needs. | Give each app its own required-variable list. The MCP service needs only `DATABASE_URL`, `INTERNAL_TOKEN` and `ANTHROPIC_API_KEY`, and only the seed command needs `SEED_APPROVER_*`. | New |
| R-06 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/nfr-design/performance-design.md > NFR10.4 cold start | The design says the MCP service's first request may take about 50 s after sleeping. NFR10.4 allows 15 s. The warm-up script is the only mitigation, and nothing says it must be repeated if the service sleeps again mid-demo. | Record the deviation from NFR10.4 and add a keep-alive ping during the demo window. | New |
| R-07 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/nfr-design/reliability-design.md > NFR10.2 post-deploy check | The check runs "after deploy" in GitHub Actions, but the Vercel and Render deploys are triggered by their own Git integrations. Nothing says how the job knows the deploy has finished or which URL to test. The job also needs the approver password as a CI secret and signs in against the live database. | Name the trigger (for example `deployment_status`, or poll until the health endpoint reports the new build). Name the CI secret and say it is used only for this job. | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| none listed | n/a | Review done by reading the artifacts against the requirements, functional spec and contracts. |

### Summary

The security design matches the upstream requirements, and the accepted risks (no approver attempt limit, email-only participant sign-in) are recorded. Two Major issues remain. The LLM timeout plus retry can outlast the function limit, and the spend tracking depends on logs that are not kept. Neither blocks a developer from building, but both should be fixed in the design before code generation, because each is a small change.
