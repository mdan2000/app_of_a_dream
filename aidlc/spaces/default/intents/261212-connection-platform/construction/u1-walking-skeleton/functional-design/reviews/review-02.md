## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-12T11:37:11Z
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/functional-design/rules.md > BR1.2 (and functional-spec.md > W1 step 4) | The resume routing list "S3 when the chat has started, S4 when an agent link is waiting, S5 when the profile is complete, S6 when an invitation exists, else S2" has no stated precedence, and read in order it is wrong. A complete profile always has a started chat, so it routes to S3. A person with an invitation routes to S3 or S5, never S6. The rule also needs facts owned by other units (`chat_conversation` U2, `agent_link` U6, `invitation` U4), and no interface or lookup is defined for them. U1 cannot implement it in the skeleton, where those tables are empty or stubbed. AC1.1.2 gives only the four steps chat, connect, waiting and invitation. | Rewrite BR1.2 as an explicit precedence, most advanced first: invitation exists, then profile complete, then agent link waiting, then chat started, else S2. Name the data source for each check (a status provider or a read-only lookup registered per unit). State the skeleton fallback when a source is absent. Add the order and the fallback to the S3 to S6 routing text in W1. | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/functional-design/functional-spec.md > Workflows (no coverage of IdentityPort.listEligible, getParticipant, requireApprover) | C2 makes U1 the provider of `listEligible` ("complete, in a demo city, not in a pending/approved group"), and U3, U4 and U5 consume it. Neither the workflows nor the rules define it. "Not in a pending/approved group" needs `match_group` or ticket state owned by U3 and U4, so Identity would have to read other units' tables or be told through events. `getParticipant` and `requireApprover` also lack a behaviour spec, such as the not-found error. The unit that carries the contract defines none of this, so U3 will build against a guess. | Add a workflow or rule for `listEligible` that says how group membership is known. For example, Matching registers an exclusion provider, or Identity filters on a participant flag that group events maintain. Define the error behaviour of `getParticipant` and `requireApprover` (Forbidden, not found). | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/functional-design/rules.md > BR1.8 and functional-spec.md > State Machine | BR1.8 says completion is "announced once", but the state machine allows complete to incomplete (a required part removed) and back, which publishes `profile.completed` again. If the profile completes with city Other, no event is published. If the city is later edited to a demo city while the profile stays complete, no transition occurs, so no row of the state machine publishes the event. That participant is never pooled by Matching. The BR1.8 guard "AND status was incomplete" excludes that path. | Define one event rule that covers re-completion and a city change from Other to a demo city. For example, publish whenever the person becomes eligible (complete and in a demo city), and keep handlers idempotent per C3. Add the missing state-machine rows. Drop or fix the "once" wording. | Resolved (reviewer) |
| R-04 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/functional-design/functional-spec.md > W4 Status card | Precedence ends "... waiting > out_of_area", but out_of_area is derived from city Other. Once U3 registers a provider that returns waiting for any non-placed participant, a city-Other person will show "waiting" instead of out_of_area. | Evaluate out_of_area first, or make it a non-overridable condition, in the W4 precedence. | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/functional-design/functional-spec.md > W3 steps 2-3 and W5 | The stubs do not say how they fill the `group.formed` payload required by C3 (sharedSlot, slotDateTime, budgetCap, reason). W5 does not say the 5 simulated Madrid participants are seeded complete with free slots and budget, which the "shared slot" match needs. The stub profile asks 6 questions, while the C8 chat contract reports progress over 5 parts. | State the stub values: seeded profiles complete with a shared slot, a fixed slotDateTime and a fixed budgetCap and reason. Note that U2 owns the 5-part progress and the stub does not have to match it. | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/functional-design/entities.md > Session; rules.md > BR1.5, BR1.6 | Session has `issuedAt` but no expiry or tampering rule. Participant sign-in needs only an email and has no verification, so anyone can resume another participant. This is acceptable for a demo but is not recorded. One cookie holds either role, so a participant sign-in silently replaces an approver session. | Add a session lifetime rule. Record the email-only sign-in as a known demo trade-off. State that a new sign-in overwrites the previous session. | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/functional-design/rules.md > BR1.9 | The `updateProfile` source values (chat, agent, edit, import) differ from the `profileSource` enum values (chat, muse, dots, import). No rule says which value of `profileSource` is stored for an agent-sourced patch, and BR1.9 checks `profileSource` only. | Add a mapping from the `source` argument to `profileSource`, or name which unit sets `profileSource`. | Resolved (reviewer) |
| R-08 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/functional-design/rules.md > BR1.10 and functional-spec.md > W6 | The shared contract C2 describes listEligible as "complete, in a demo city, not in a pending/approved group". The spec makes Identity return only complete and in-city, and leaves group exclusion to Matching. This is a deliberate and documented split, but it differs from the contract line that U3 reads. | Add a one-line note, or align the contract wording, so the U3 designer does not assume Identity already excludes grouped people. | New |
| R-09 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/functional-design/functional-spec.md > W5 and W3 step 2 | Only Madrid has seeded simulated participants. A skeleton participant in another demo city never gets a round-stub group and stays at "waiting". | State that the skeleton demo path is Madrid-only, or seed a few simulated people per demo city. | New |
| R-10 | Minor | aidlc/spaces/default/intents/261212-connection-platform/construction/u1-walking-skeleton/functional-design/rules.md > BR1.2 | When a returning email signs in with a different name, the spec does not say whether the stored name is kept or overwritten. | State that the stored name is kept (or updated). | New |

> R-01 Reviewer note: BR1.2 now gives an ordered first-match routing (invited, complete, muse/dots, any field, else S2) and reads only Identity's own fields plus the status endpoint.

> R-02 Reviewer note: W6 defines listEligible, getParticipant (NotFound) and requireApprover (Forbidden), with BR1.10/BR1.11. Group-membership filtering is assigned to Matching, not Identity.

> R-03 Reviewer note: BR1.8 publishes profile.completed on each false-to-true eligibility transition, consumers are idempotent by participantId, and the state machine covers Other to demo city.

> R-04 Reviewer note: W4 handles out_of_area first, before any provider is asked, so it cannot be outranked by waiting.

> R-05 Reviewer note: W3 specifies the stub group.formed payload field by field and W5 specifies the seeded profiles. The question count is 5, matching C8.

> R-06 Reviewer note: W7 sets a 12-hour/browser-close expiry, tampered cookie means signed out, a role switch replaces the session, and email-only sign-in is recorded as a deliberate demo trade-off.

> R-07 Reviewer note: BR1.9 maps source chat/agent/import to profileSource and states that edit never changes it.

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| none listed | n/a | No validation tools are defined for this stage. |

### Summary

All seven prior findings are resolved. The routing precedence, port behaviour, event idempotency and session rules are now concrete enough to implement without guessing. Only three non-blocking Minor notes remain.
