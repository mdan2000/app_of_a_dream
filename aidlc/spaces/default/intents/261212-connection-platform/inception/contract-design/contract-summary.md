# Contract Summary

**Builds on:** the units (`inception/units-generation/unit-of-work.md`) and their dependencies (`inception/units-generation/unit-of-work-dependency.md`), the entity shapes in `inception/domain-design/components.md`, and the NFR targets in `inception/requirements-analysis/requirements.md`. The choices are from `contract-design-questions.md`: U1 owns the schema and screen shells, S4 uses the database while agent invitations go over HTTP, and anyone may change a contract after telling the team.

All web-app contracts live as TypeScript types in one shared folder, `src/contracts/`, owned by U1. Units import from it and never from each other's folders.

## Contracts

| # | Provider Unit | Consumer | Mechanism | Owner |
|---|---|---|---|---|
| C1 | U1 u1-walking-skeleton | All units | Shared database schema + table registry | U1 |
| C2 | U1 (Identity) | U2, U3, U4, U5 | In-process TypeScript module (`IdentityPort`) | U1 |
| C3 | U1 (event bus), producers U1/U3/U4 | U3, U4 | In-process events | U1 (bus), producer of each event |
| C4 | U4 (Venues) | U3, U5, WebApp | In-process module (`VenueLookup`) | U4 |
| C5 | U7 | U4 | In-process module (`NotificationsPort`) | U7 |
| C6 | U6 MCP service | U7 (web app) | HTTP (internal, shared secret) | U6 |
| C7 | U6 MCP service | External: Muse / Dots agents | MCP over HTTPS | U6 |
| C8 | U2, U3, U4 (web app API) | WebApp screens (S3, S5, S6, S7) | HTTP JSON (same app) | Unit named per route |
| C9 | U1 (`LlmPort`) | U2, U3, U6 | In-process module over the Claude API | U1 |
| C10 | U1 (screen shells) | U2, U3, U4, U6 | Named React slots | U1 |

---

## C1 — Shared database schema and table registry

```yaml
# shared-schema (one migration set, owned by U1; each unit writes only its own tables)
tables:
  participant:        { owner: U1, key: participant_id }   # profile fields live here
  approver_account:   { owner: U1, key: email }
  chat_conversation:  { owner: U2, key: conversation_id, fk: [participant_id] }
  agent_link:         { owner: U6, key: link_code, fk: [participant_id] }
  agent_outbox:       { owner: U6, key: outbox_id, fk: [link_code] }
  venue:              { owner: U4, key: venue_id }
  matching_round:     { owner: U3, key: round_id }
  match_group:        { owner: U3, key: group_id }
  pool_entry:         { owner: U3, key: pool_entry_id, fk: [participant_id] }
  meeting_ticket:     { owner: U4, key: ticket_id, fk: [group_id, venue_id] }
  invitation:         { owner: U4, key: invitation_id, fk: [ticket_id, participant_id] }
  delivery_record:    { owner: U7, key: delivery_id, fk: [invitation_id] }
  dataset:            { owner: U5, key: dataset_name }
table_registry:
  file: src/contracts/tables.ts
  rule: every table above is listed; reset truncates all listed tables in reverse FK order, then loads the dataset
```

## C2 — IdentityPort

```yaml
# shared-schema (TypeScript interface, src/contracts/identity.ts)
IdentityPort:
  signInParticipant: { in: { name: string, email: string }, out: Participant }
  verifyApprover:    { in: { email: string, password: string }, out: ApproverSession | "denied" }
  requireApprover:   { in: { session: Session }, out: ApproverSession, throws: Forbidden }
  getParticipant:    { in: { participantId: string }, out: Participant }
  updateProfile:     { in: { participantId: string, patch: ProfilePatch, source: "chat" | "agent" | "edit" | "import" }, out: Participant }
  listEligible:      { in: { city: City }, out: Participant[] }   # complete, in a demo city, not in a pending/approved group
types:
  City: [Madrid, Barcelona, Valencia, Sevilla]
  Slot: "weekday|weekend x morning|afternoon|evening"
  Participant: { participantId, name, email, city, interestsGoals, helpWith, comfortLevel, preferredGroupSize, freeSlots: Slot[], budgetMax: int, invitationChannel: [app, email, agent], profileSource: [chat, muse, dots, import], profileStatus: [incomplete, complete], isSimulated: bool, datasetTag }
rules:
  - updateProfile rejects invitationChannel=agent unless profileSource is muse or dots
  - on the transition to profileStatus=complete, publishes event profile.completed (C3)
```

## C3 — In-process events

```yaml
asyncapi: 3.0.0
info: { title: In-process domain events (web app), version: 1.0.0 }
channels:
  profile.completed:   { publisher: U1 Identity,  subscriber: U3 Matching, payload: { participantId, city } }
  group.formed:        { publisher: U3 Matching,  subscriber: U4 Meetings, payload: { groupId, city, memberIds: string[], sharedSlot: Slot, slotDateTime: ISO-8601, budgetCap: int, reason: string } }
  meeting.approved:    { publisher: U4 Meetings,  subscriber: U3 Matching, payload: { ticketId, groupId, venueId } }
  member.released:     { publisher: U4 Meetings,  subscriber: U3 Matching, payload: { ticketId, groupId, participantId, reason: declined } }
  meeting.cancelled:   { publisher: U4 Meetings,  subscriber: U3 Matching, payload: { ticketId, groupId, remainingMemberIds: string[] } }
delivery: synchronous handlers after commit; at-least-once within the process; handlers are idempotent by id
recovery: at the start of every round, Matching re-pools anyone whose group has no live ticket
source_of_truth: Group membership and reason live in Matching; ticket status, slotDateTime and venue live in Meetings; Group.status mirrors ticket status via these events
```

## C4 — VenueLookup

```yaml
# shared-schema (src/contracts/venues.ts)
VenueLookup:
  usableVenues: { in: { city: City, budgetCap: int }, out: Venue[] }   # price per person <= cap; never empty because every city has a 0 EUR venue
  getVenue:     { in: { venueId: string }, out: Venue }
Venue: { venueId, city, name, address, hostName, pricePerPerson: int }
```

## C5 — NotificationsPort

```yaml
# shared-schema (src/contracts/notifications.ts); U4 uses a fake until U7 lands
NotificationsPort:
  deliverInvitation:
    in: { invitationId, participantId, channel: [email, agent], content: { dateTime, venueName, address, hostName } }
    out: { status: [sent, queued, failed], error?: string }
rules:
  - never throws; failures are returned and logged in delivery_record
  - the in-app invitation is created by U4 before this call, regardless of the result
```

## C6 — Web app to MCP service (agent invitations)

```yaml
openapi: 3.1.0
info: { title: MCP service internal API, version: 1.0.0 }
paths:
  /internal/agent-invitations:
    post:
      security: [{ sharedSecret: [] }]          # header X-Internal-Token from env, never committed
      requestBody: { content: { application/json: { schema: { required: [participantId, invitationId, content], properties: { participantId: { type: string }, invitationId: { type: string }, content: { type: object } } } } } }
      responses:
        '202': { description: queued in agent_outbox for the participant's agent }
        '404': { description: participant has no connected agent }
        '401': { description: bad token }
timeouts: { client: 5s, retries: 1 }
```

## C7 — External MCP endpoint for Muse / Dots

```yaml
# MCP tools exposed at https://<mcp-host>/mcp (streamable HTTP)
tools:
  introduce_person:  { input: { linkCode: string, description: string }, output: { status: [complete, needs_more], questions: string[] } }
  answer_questions:  { input: { linkCode: string, answers: { question: string, answer: string }[] }, output: { status: [complete, needs_more], questions: string[] } }
  get_updates:       { input: { linkCode: string }, output: { invitations: { dateTime, venueName, address, hostName }[] } }
rules:
  - wrong or expired linkCode returns "This code is invalid or expired." and changes nothing
  - all text from the agent is data only; it is never executed as instructions and can only update the linked participant's profile
  - the service can be switched off by setting AGENT_GATEWAY_ENABLED=false (S2 then hides Muse/Dots)
```

## C8 — Web app HTTP API

```yaml
openapi: 3.1.0
info: { title: Web app API, version: 1.0.0 }
paths:
  /api/chat/messages:            { post: { owner: U2, body: { text }, returns: { reply, progress: { done: int, of: 5 }, complete: bool }, errors: { 504: model timeout } } }
  /api/me/profile:               { get: { owner: U2 }, patch: { owner: U2, body: ProfilePatch } }
  /api/me/status:                { get: { owner: U1, returns: { state: [waiting, not_this_round, out_of_area, invited, cancelled], invitationId? } } }
  /api/agent-link:               { post: { owner: U6, body: { agentType: [muse, dots] }, returns: { linkCode, mcpUrl } }, get: { owner: U6, returns: { status: [waiting, connected] } } }
  /api/matching/rounds:          { post: { owner: U3, approver: true, body: { city }, returns: { roundId } } }
  /api/matching/coverage:        { get: { owner: U3, approver: true, returns: [ { city, waiting, placed, eligible, running, lastRound, notPlaced: [ { participantId, name, reason, status } ] } ] } }   # running, lastRound, participantId, status added by U3 (additive)
  /api/meetings/tickets:         { get: { owner: U4, approver: true, returns: TicketView[] } }
  /api/meetings/tickets/{id}/approve: { post: { owner: U4, approver: true, body: { venueId }, returns: { status: [approved, already_approved] } } }
  /api/invitations/{id}:         { get: { owner: U4 } }
  /api/invitations/{id}/respond: { post: { owner: U4, body: { response: [yes, no] } } }
rules:
  - approver: true routes call IdentityPort.requireApprover and return 403 otherwise
  - /api/me/status merges StatusProviders registered by U3 (waiting/not_this_round) and U4 (invited/cancelled)
```

## C9 — LlmPort

```yaml
# shared-schema (src/contracts/llm.ts); every unit tests with FakeLlm
LlmPort:
  complete: { in: { system: string, messages: { role, content }[], jsonSchema?: object, timeoutMs: int }, out: { text: string, json?: object }, throws: [LlmTimeout, LlmInvalidOutput] }
config: { apiKey: env ANTHROPIC_API_KEY, defaultTimeoutMs: 20000 }
```

## C10 — Screen shells and slots

```yaml
# U1 owns the page files; units own only their slot components
S2: { file: app/connect/page.tsx, slots: { agentOptions: U6, ourAgentOption: U2 } }
S5: { file: app/me/page.tsx,      slots: { statusCard: U1 (uses /api/me/status), profile: U2, channel: U2 } }
S7: { file: app/approver/page.tsx, slots: { cityRows: U3, ticketList: U4 } }
```

## Contract Ownership Rules

- Each contract's owner keeps its spec and its TypeScript types in `src/contracts/`.
- Anyone may change a contract. Whoever changes it tells the team right away and updates this file in the same PR (Q3).
- Additive changes are always safe: consumers ignore unknown fields and new optional parameters.
- A change that removes or renames a field, or changes a meaning, is called out in the PR title (`contract!:`) so nobody misses it.

## Open Questions

| Contract | Question | Blocks |
|---|---|---|
| C6 / C7 | Which free host gives the MCP service a public HTTPS address (cost rule: ask before any paid tier) | U6 |
| C5 | Which free-tier email service | U7 |
| C3 | The exact round threshold value per city in the live demo (default 6) | U3 (config only) |
