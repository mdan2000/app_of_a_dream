# Component Catalogue

**Builds on:** the requirements (`inception/requirements-analysis/requirements.md`), the stories (`inception/user-stories/stories.md`) and team practices (`inception/practices-discovery/team-practices.md`). The boundary choices are from `domain-design-questions.md` (Q1-Q4). Decisions are recorded in `decisions.md`.

```yaml
components:
  - name: Identity
    summary: Participants (with their learned profile) and approver accounts; sign-in.
    behaviour: >
      Creates or resumes a participant by email with no verification (FR1.1). Verifies approver
      email + password against configured accounts (FR1.2). Holds the learned profile on the
      participant: interests/goals, communication style, free-time slots, budget, city, invitation
      channel (FR2.2, FR4.1, FR4.2). Rejects channel "agent" unless profileSource is muse or dots.
      Marks a profile complete only when all required parts are present; a city outside the four
      demo cities is saved but flagged ineligible for matching (FR2.5). Edits made while the
      participant is in a pending group take effect from the next round.
    responsibilities:
      - Participant and approver records
      - Sign-in and sessions
      - Profile storage, validation, completeness and eligibility
      - Invitation-channel preference
    depends_on: []
    dependents:
      - component: WebApp
        interaction: sign-in, read and edit profile and channel
      - component: ProfileAgent
        interaction: write profile fields gathered in chat
      - component: AgentGateway
        interaction: write profile fields shared by Muse/Dots
      - component: DemoData
        interaction: create simulated participants
      - component: Matching
        interaction: read complete, eligible profiles
      - component: Meetings
        interaction: resolve members and approver identity
      - component: Notifications
        interaction: read channel preference and email
    external_dependencies:
      - name: Application database
        kind: database
        purpose: store participants, approver accounts and sessions
    entities:
      - name: Participant
        identifier: participantId
        attributes: [name, email, city, interestsGoals, helpWith, comfortLevel, preferredGroupSize, freeSlots, budgetMax, invitationChannel, profileSource, profileStatus, isSimulated, datasetTag]
      - name: ApproverAccount
        identifier: email
        attributes: [displayName, passwordHash]

  - name: ProfileAgent
    summary: Our own chat agent that builds a profile by conversation.
    behaviour: >
      Runs a Claude-backed conversation that collects the five profile parts (interests/goals,
      communication style, free time, budget, city) and writes each answer to Identity as it is
      given (FR2.1-FR2.3). On model failure or >20 s, returns a retryable error and keeps answers
      (FR2.4). Tells out-of-area people the demo cities (FR2.5).
    responsibilities:
      - Chat conversation state and prompts
      - Extracting profile fields from replies
    depends_on:
      - component: Identity
        interaction: save profile fields and completion
        style: sync
    dependents:
      - component: WebApp
        interaction: send and receive chat messages
    external_dependencies:
      - name: Claude API
        kind: third-party-api
        purpose: conversation and field extraction
    entities:
      - name: ChatConversation
        identifier: conversationId
        attributes: [messages, status, updatedAt]
        references:
          - entity: Participant
            owned_by: Identity
            relationship: each conversation belongs to one participant

  - name: AgentGateway
    summary: MCP server that a person's Muse/Dots agent connects to.
    behaviour: >
      Exposes a public MCP endpoint (FR3.1). Issues one-time link codes tying an agent connection to
      exactly one participant; rejects wrong or expired codes without changing data (FR3.5). Turns a
      free-text description into profile fields via Claude, then asks follow-up questions for the
      missing parts (FR3.2, FR3.3). Treats all agent text as data only: it can never change
      permissions or another person's profile (NFR6). Can be switched off by one setting (FR3.6).
      Offers invitations to a connected agent when Notifications asks (FR8.3).
    responsibilities:
      - MCP endpoint and tools
      - Link codes and connection status
      - Description extraction and follow-up questions
      - Delivering invitations to agents
    depends_on:
      - component: Identity
        interaction: write shared profile fields and mark completion
        style: sync
    dependents:
      - component: WebApp
        interaction: get link code and connection status for S4
      - component: Notifications
        interaction: deliver an invitation through the agent
    external_dependencies:
      - name: Claude API
        kind: third-party-api
        purpose: extract profile fields from the agent's description
      - name: Muse / Dots agents
        kind: third-party-api
        purpose: external agents calling our MCP endpoint
    entities:
      - name: AgentLink
        identifier: linkCode
        attributes: [agentType, status, expiresAt, pendingQuestions, pendingInvitations]
        references:
          - entity: Participant
            owned_by: Identity
            relationship: each link code belongs to one participant

  - name: Venues
    summary: Made-up venues with hosts, per city.
    behaviour: >
      Holds 3-5 venues per demo city with name, address, host and price per person, including at
      least one at 0 EUR (FR9.1). Lists venues for a city at or under a budget cap (FR7.2).
    responsibilities:
      - Venue records
      - Venue lookup by city and budget
    depends_on: []
    dependents:
      - component: WebApp
        interaction: show venue choices
      - component: DemoData
        interaction: seed venues
      - component: Matching
        interaction: confirm a usable venue exists for a group's cap
      - component: Meetings
        interaction: validate the chosen venue
    external_dependencies:
      - name: Application database
        kind: database
        purpose: store venues
    entities:
      - name: Venue
        identifier: venueId
        attributes: [city, name, address, hostName, pricePerPerson]

  - name: DemoData
    summary: Loads the kit and synthetic people; resets to a named dataset.
    behaviour: >
      Imports kit people in Madrid, Barcelona, Valencia and Sevilla as complete simulated profiles
      using the stated mapping table (US4.5); defaults unreadable fields and reports them without
      skipping rows (FR5.3). Loads extra synthetic people and resets the database to a named dataset
      (FR5.2). Seeds venues.
    responsibilities:
      - Kit import and mapping
      - Named datasets and reset
      - Import report
    depends_on:
      - component: Identity
        interaction: create simulated participants
        style: sync
      - component: Venues
        interaction: seed venues
        style: sync
    dependents: []
    external_dependencies:
      - name: Hackathon kit files
        kind: other
        purpose: source of the 200 simulated people (kit_hackathon_networking/)
    entities:
      - name: Dataset
        identifier: datasetName
        attributes: [description, sourceFiles, importReport]

  - name: Matching
    summary: Automatic per-city rounds, grouping, the nobody-left-out fallback and coverage.
    behaviour: >
      Starts a city round when at least 6 eligible ungrouped profiles wait there (configurable), or
      on the approver's "Run a round now"; never two rounds per city at once (FR6.1). Applies hard
      filters: same city, a shared slot, and a venue at or under the group's budget cap (the lowest
      member maximum) (FR6.2). Asks Claude to group by interests and style into 3-15 people with a
      reason; validates output, retries once, then falls back to rule-based grouping (FR6.3, FR6.7).
      Retries unplaced people for 2 more rounds, then adds them to the best-fitting pending group
      under 15 (FR6.4). A person is in at most one pending/approved group (FR6.6). Emits
      "group formed" with the earliest shared slot (FR6.5). Re-pools people on "member released" or
      "meeting cancelled". Produces a coverage report per round (FR6.8).
    responsibilities:
      - Round triggering and locking per city
      - Filtering, grouping and fallback
      - Pool and missed-round tracking
      - Coverage report
    depends_on:
      - component: Identity
        interaction: read eligible profiles
        style: sync
      - component: Venues
        interaction: check a usable venue exists for the cap
        style: sync
      - component: Meetings
        interaction: receive "member released" and "meeting cancelled" to re-pool people
        style: event
    dependents:
      - component: WebApp
        interaction: run a round now; read coverage and status
      - component: Meetings
        interaction: receive "group formed" to create tickets
    external_dependencies:
      - name: Claude API
        kind: third-party-api
        purpose: group people by interests and style, write reasons
    entities:
      - name: MatchingRound
        identifier: roundId
        attributes: [city, trigger, status, startedAt, eligibleCount, placedCount]
      - name: Group
        identifier: groupId
        attributes: [city, memberIds, sharedSlot, budgetCap, reason, status]
        references:
          - entity: Participant
            owned_by: Identity
            relationship: a group has 3-15 participants
      - name: PoolEntry
        identifier: poolEntryId
        attributes: [missedRounds, notPlacedReason, status]
        references:
          - entity: Participant
            owned_by: Identity
            relationship: each pool entry is one participant waiting in their city

  - name: Meetings
    summary: Meeting tickets, approval with a venue, in-app invitations and attendance.
    behaviour: >
      Creates a pending ticket on "group formed" (FR6.5). Lists pending tickets oldest first
      (FR7.1). Approves a ticket only with a venue in its city at or under the cap; approving twice
      has no second effect, and an already approved ticket answers "Already approved" (FR7.2, FR7.3).
      On approval creates in-app invitations with date/time, venue and host only (FR8.1) and asks
      Notifications to send email or agent copies per channel (FR8.2, FR8.3). Records "I'll be there"
      / "Can't go"; a decline emits "member released"; when members minus declines fall below 3 the
      meeting is cancelled and emits "meeting cancelled" (FR8.4). Reports attendance counts.
    responsibilities:
      - Tickets and approval
      - In-app invitations
      - Attendance, declines and cancellation
    depends_on:
      - component: Matching
        interaction: receive "group formed" events
        style: event
      - component: Venues
        interaction: validate the chosen venue
        style: sync
      - component: Identity
        interaction: resolve members and approver
        style: sync
      - component: Notifications
        interaction: send email / agent copies of invitations
        style: async
    dependents:
      - component: WebApp
        interaction: pending tickets, approve, invitation, respond
      - component: Matching
        interaction: receive "member released" / "meeting cancelled"
    external_dependencies:
      - name: Application database
        kind: database
        purpose: store tickets, invitations, attendance
    entities:
      - name: MeetingTicket
        identifier: ticketId
        attributes: [city, slotDateTime, budgetCap, reason, status, venueId, approvedBy, approvedAt]
        references:
          - entity: Group
            owned_by: Matching
            relationship: each ticket is for one group
          - entity: Venue
            owned_by: Venues
            relationship: an approved ticket has one venue
          - entity: ApproverAccount
            owned_by: Identity
            relationship: approved by one approver
      - name: Invitation
        identifier: invitationId
        attributes: [ticketId, response, respondedAt]
        references:
          - entity: Participant
            owned_by: Identity
            relationship: one invitation per member per ticket

  - name: Notifications
    summary: Email and through-the-agent delivery of invitations.
    behaviour: >
      Sends the invitation content by the participant's channel: email via a free-tier service, or
      through AgentGateway. A failure is logged and never blocks the in-app invitation (FR8.2,
      FR8.3; NFR3).
    responsibilities:
      - Email delivery
      - Agent delivery requests
      - Delivery log
    depends_on:
      - component: Identity
        interaction: read channel and email
        style: sync
      - component: AgentGateway
        interaction: deliver through the agent
        style: sync
    dependents:
      - component: Meetings
        interaction: request delivery of an invitation
    external_dependencies:
      - name: Email service (free tier)
        kind: third-party-api
        purpose: send invitation emails
    entities:
      - name: DeliveryRecord
        identifier: deliveryId
        attributes: [channel, status, error, sentAt]
        references:
          - entity: Invitation
            owned_by: Meetings
            relationship: each delivery is for one invitation

  - name: WebApp
    summary: Participant screens S1-S6 and the approver screen S7, in EN/ES.
    behaviour: >
      Renders the screens in mockups.md with shadcn/ui; validates inputs inline; polls status every
      3 s; never shows group members on invitations; hides Muse/Dots when switched off.
    responsibilities:
      - All user-facing screens and copy (EN/ES)
      - Calling component APIs on behalf of users
    depends_on:
      - component: Identity
        interaction: sign-in, profile, channel
        style: sync
      - component: ProfileAgent
        interaction: chat
        style: sync
      - component: AgentGateway
        interaction: link code and connection status
        style: sync
      - component: Venues
        interaction: venue choices
        style: sync
      - component: Matching
        interaction: run a round now, coverage, participant status
        style: sync
      - component: Meetings
        interaction: tickets, approval, invitations, responses
        style: sync
    dependents: []
    external_dependencies: []
    entities: []
```

## Component Diagram

```mermaid
graph LR
  WebApp -->|sign-in, profile| Identity
  WebApp -->|chat| ProfileAgent
  WebApp -->|link code, status| AgentGateway
  WebApp -->|venue choices| Venues
  WebApp -->|run round, coverage| Matching
  WebApp -->|tickets, invitations| Meetings
  ProfileAgent -->|save profile| Identity
  AgentGateway -->|save profile| Identity
  DemoData -->|create simulated people| Identity
  DemoData -->|seed| Venues
  Matching -->|read profiles| Identity
  Matching -->|usable venue?| Venues
  Matching -.->|event: group formed| Meetings
  Meetings -.->|event: released / cancelled| Matching
  Meetings -->|validate venue| Venues
  Meetings -->|members, approver| Identity
  Meetings -->|send copies| Notifications
  Notifications -->|channel, email| Identity
  Notifications -->|deliver via agent| AgentGateway
```

<!-- Text fallback: WebApp calls Identity, ProfileAgent, AgentGateway, Venues, Matching and Meetings. ProfileAgent and AgentGateway write profiles to Identity. DemoData creates simulated people in Identity and seeds Venues. Matching reads Identity and Venues and emits "group formed" to Meetings; Meetings emits "member released"/"meeting cancelled" back to Matching. Meetings uses Venues, Identity and Notifications. Notifications uses Identity and AgentGateway. -->

## Component Summary

| Component | Purpose | Depends On | Dependents | Entities Owned |
|---|---|---|---|---|
| Identity | Participants with profile, approvers, sign-in | none | WebApp, ProfileAgent, AgentGateway, DemoData, Matching, Meetings, Notifications | Participant, ApproverAccount |
| ProfileAgent | Our chat agent | Identity | WebApp | ChatConversation |
| AgentGateway | MCP server for Muse/Dots | Identity | WebApp, Notifications | AgentLink |
| Venues | Venues per city | none | WebApp, DemoData, Matching, Meetings | Venue |
| DemoData | Kit import, datasets, reset | Identity, Venues | none | Dataset |
| Matching | Rounds, groups, fallback, coverage | Identity, Venues, Meetings (event) | WebApp, Meetings | MatchingRound, Group, PoolEntry |
| Meetings | Tickets, approval, in-app invitations, attendance | Matching (event), Venues, Identity, Notifications | WebApp, Matching | MeetingTicket, Invitation |
| Notifications | Email and agent delivery | Identity, AgentGateway | Meetings | DeliveryRecord |
| WebApp | Screens S1-S7 | Identity, ProfileAgent, AgentGateway, Venues, Matching, Meetings | none | none |

## Entity Ownership

| Entity | Owning Component | Identifier | Attributes | References |
|---|---|---|---|---|
| Participant | Identity | participantId | name, email, city, interestsGoals, helpWith, comfortLevel, preferredGroupSize, freeSlots, budgetMax, invitationChannel, profileSource, profileStatus, isSimulated, datasetTag | none |
| ApproverAccount | Identity | email | displayName, passwordHash | none |
| ChatConversation | ProfileAgent | conversationId | messages, status, updatedAt | Participant |
| AgentLink | AgentGateway | linkCode | agentType, status, expiresAt, pendingQuestions, pendingInvitations | Participant |
| Venue | Venues | venueId | city, name, address, hostName, pricePerPerson | none |
| Dataset | DemoData | datasetName | description, sourceFiles, importReport | none |
| MatchingRound | Matching | roundId | city, trigger, status, startedAt, eligibleCount, placedCount | none |
| Group | Matching | groupId | city, memberIds, sharedSlot, budgetCap, reason, status | Participant |
| PoolEntry | Matching | poolEntryId | missedRounds, notPlacedReason, status | Participant |
| MeetingTicket | Meetings | ticketId | city, slotDateTime, budgetCap, reason, status, venueId, approvedBy, approvedAt | Group, Venue, ApproverAccount |
| Invitation | Meetings | invitationId | ticketId, response, respondedAt | Participant |
| DeliveryRecord | Notifications | deliveryId | channel, status, error, sentAt | Invitation |

## External Dependencies

| Component | Dependency | Kind | Purpose |
|---|---|---|---|
| Identity, Venues, Meetings | Application database | database | Persist records |
| ProfileAgent, AgentGateway, Matching | Claude API | third-party-api | Conversation, extraction, grouping |
| AgentGateway | Muse / Dots agents | third-party-api | External agents calling our MCP endpoint |
| DemoData | Hackathon kit files | other | Source of simulated people |
| Notifications | Email service (free tier) | third-party-api | Invitation emails |

## Rationale

| Component | Why it is a separate building block |
|---|---|
| Identity | One owner for "who is this person and what do we know about them"; both agents write the same profile (Q1: merged here rather than a separate Profiles component) |
| ProfileAgent | Distinct concern (conversation, prompts) and the walking-skeleton path; can be built by one person |
| AgentGateway | Highest-risk integration with its own protocol (MCP) and a switch-off; isolated so the cut-off doesn't touch other code |
| Venues | Distinct data with its own lookup rule (city + cap), used by three components (Q2) |
| DemoData | Changes for demo reasons only; keeps import/mapping out of core logic |
| Matching | The core algorithm, with distinct change rate and the most tests (80% floor) |
| Meetings | Distinct lifecycle (pending → approved → cancelled) and the approver's workflow |
| Notifications | External delivery channels that may fail without affecting in-app (Q3 split) |
| WebApp | UI layer; one place for screens and EN/ES copy |

**Deliberate cycle:** Matching ↔ Meetings is an **event** cycle (Q4). Matching emits "group formed", which Meetings consumes. Meetings emits "member released" / "meeting cancelled", which Matching consumes. Neither component calls the other directly, so each can be built and tested alone with fake events (see ADR-004).

**Alternatives rejected:** a separate Profiles component and per-agent profile copies (Q1); venues inside Meetings or DemoData (Q2); all delivery inside Meetings, or all in Notifications (Q3); direct calls, or merging Matching and Meetings (Q4). See `decisions.md`.
