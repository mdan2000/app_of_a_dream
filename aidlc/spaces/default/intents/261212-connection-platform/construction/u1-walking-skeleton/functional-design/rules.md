# Business Rules — u1-walking-skeleton

**Builds on:** stories US1.1 and US1.2 in `inception/user-stories/stories.md`, requirements FR1.1-FR1.3 and NFR4 in `inception/requirements-analysis/requirements.md`, and contract C2 in `inception/contract-design/contract-summary.md`.

```yaml
rules:
  - id: BR1.1
    statement: A new email creates a participant and opens "Connect your agent".
    category: policy
    applies_to: Participant
    trigger: participant sign-in submitted
    logic: IF no participant has this email (lower-cased, trimmed) THEN create one with the given name, set the session cookie (role participant) and route to S2
    violation: n/a
    source: FR1.1
  - id: BR1.2
    statement: A returning email resumes the same participant at their current step.
    category: policy
    applies_to: Participant
    trigger: participant sign-in submitted
    logic: >
      IF a participant has this email THEN set the session cookie for that participant and route by
      the FIRST matching condition, checked in this order: (1) status from /api/me/status is invited
      -> S6; (2) profileStatus is complete -> S5; (3) profileSource is muse or dots -> S4;
      (4) any profile field is set -> S3; (5) otherwise -> S2. Identity reads only its own
      Participant fields plus the status endpoint (which merges registered status providers), so it
      never reads U2/U4/U6 tables.
    violation: n/a
    source: FR1.1
  - id: BR1.3
    statement: Name and email are validated and nothing typed is lost.
    category: validation
    applies_to: sign-in form
    trigger: submit
    logic: IF name is blank or over 80 characters, OR email is not a valid address, THEN reject naming the field and the fix, and keep both typed values
    violation: "Enter your name" / "Enter a valid email, like ana@example.com"
    source: FR1.1
  - id: BR1.4
    statement: The language switch changes every label at once and holds for the session.
    category: policy
    applies_to: all screens
    trigger: EN/ES toggle
    logic: IF the person switches language THEN all copy re-renders in that language and the choice is kept in a cookie for the session
    violation: n/a
    source: FR1.3
  - id: BR1.5
    statement: Only a seeded approver with the right password gets an approver session.
    category: authorization
    applies_to: ApproverAccount
    trigger: approver sign-in submitted
    logic: IF the email matches an ApproverAccount AND the password verifies against its hash THEN set the session cookie with role approver and open S7, ELSE refuse with "Not an approver account" and show no ticket data
    violation: "Not an approver account" (same message for unknown email and wrong password)
    source: FR1.2
  - id: BR1.6
    statement: Every approver-only route checks the approver session.
    category: authorization
    applies_to: approver routes (approve, run a round, coverage, ticket list)
    trigger: any request to an approver route
    logic: IF the session role is not approver THEN return "forbidden" and no data
    violation: HTTP 403
    source: FR1.2
  - id: BR1.7
    statement: Secrets are never committed.
    category: constraint
    applies_to: repository
    trigger: every commit
    logic: Session signing key, Claude key and seed passwords come only from environment settings; the repository holds only an example env file with placeholder names
    violation: CI secret scan fails the pull request
    source: NFR4
  - id: BR1.8
    statement: A profile becomes complete only when every required part is set; profile.completed is published whenever a profile becomes eligible for matching.
    category: constraint
    applies_to: Participant
    trigger: updateProfile
    logic: >
      Compute eligible = (interestsGoals, comfortLevel, preferredGroupSize, at least one freeSlot,
      budgetMax and city all set) AND city is one of the four demo cities. Set profileStatus to
      complete when all parts are set (any city), else incomplete. IF eligible is true after the
      update AND was false before it THEN publish profile.completed { participantId, city }.
      Consumers treat the event idempotently by participantId (a participant already pooled or in a
      live group is ignored), so a repeat after incomplete -> complete is harmless.
    violation: n/a
    source: FR2.2
  - id: BR1.10
    statement: listEligible returns complete profiles in a demo city; group membership is filtered by Matching, not Identity.
    category: policy
    applies_to: IdentityPort.listEligible
    trigger: call from Matching
    logic: Return participants WHERE profileStatus = complete AND city = the requested demo city. Excluding members of live groups is Matching's job (it owns groups and pool entries).
    violation: unknown city -> empty list
    source: FR6.1
  - id: BR1.11
    statement: Identity lookups fail explicitly.
    category: validation
    applies_to: IdentityPort.getParticipant, IdentityPort.requireApprover
    trigger: any call
    logic: getParticipant with an unknown id throws NotFound; requireApprover with no session or a participant session throws Forbidden (HTTP 403 at the route).
    violation: NotFound / Forbidden
    source: FR1.2
  - id: BR1.9
    statement: The agent invitation channel is only allowed for agent-sourced profiles.
    category: validation
    applies_to: Participant.invitationChannel
    trigger: updateProfile
    logic: >
      IF invitationChannel is agent AND profileSource is not muse or dots THEN reject the change.
      The updateProfile `source` argument (chat | agent | edit | import) sets profileSource only on
      the first write: chat -> chat, agent -> the agentType of the link (muse | dots), import ->
      import; edit never changes profileSource.
    violation: "Invitations through an agent need a connected agent"
    source: FR4.2
```

## Summary

| Rule | What it says | Source |
|---|---|---|
| BR1.1 | New email → new participant → S2 | FR1.1 |
| BR1.2 | Same email resumes at the current step | FR1.1 |
| BR1.3 | Field-level validation; typed values kept | FR1.1 |
| BR1.4 | EN/ES switch for the whole session | FR1.3 |
| BR1.5 | Approver sign-in by seeded email + hashed password | FR1.2 |
| BR1.6 | Approver routes check the approver session | FR1.2 |
| BR1.7 | No secrets in the repository | NFR4 |
| BR1.8 | Completion rule; profile.completed on becoming eligible (idempotent for consumers) | FR2.2 |
| BR1.9 | Agent channel only for agent-sourced profiles; source mapping | FR4.2 |
| BR1.10 | listEligible = complete + demo city; Matching filters groups | FR6.1 |
| BR1.11 | Unknown participant → NotFound; non-approver → Forbidden | FR1.2 |
