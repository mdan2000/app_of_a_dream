# User Flows — User-Powered Connection Platform

**Builds on:** the intent statement (`ideation/intent-capture/intent-statement.md`), the scope document (`ideation/scope-definition/scope-document.md`) and the intent backlog (`ideation/scope-definition/intent-backlog.md`). Screens S1-S7 are in `wireframes.md`.

## Core Flow (happy path)

```
[S1 Sign in] --> [S2 Connect your agent] --+--> [S3 Chat with our agent] --+
                                           |                               |
                                           +--> [S4 Connect Muse/Dots] ----+
                                                                           v
                    [S6 Invitation] <-- (approved) <-- [S5 Waiting: status + profile]
                          |                                   ^
                          v                                   | automatic matching
                    "I'll be there"                           | round
                                                              |
[S1 Sign in (approver)] --> [S7 Pending tickets] -- pick venue + Approve --+
```

<!-- Text fallback: a participant signs in, chooses how to connect, builds a profile either by chatting with our agent or by connecting Muse or Dots, then waits on the status-and-profile screen while matching runs automatically. Separately, the approver signs in, sees pending meeting tickets, picks a venue and approves; the approval sends the invitation, which the participant accepts. -->

## Flow 1: Participant builds a profile with our agent

```
Flow: Build profile with our agent
Persona: Participant without Muse/Dots (intent: Target Customer)
Trigger: Chooses "Talk to our agent" on S2
Steps:
  1. S3 -> answers the agent's questions -> profile progress fills (n of 8)
  2. S3 -> profile complete -> "See what I learned" -> S5
  3. S5 -> checks summary, edits a field -> "Saved"
Success outcome: S5 shows "We're finding your group" with a full profile
Error paths:
  - Connection lost mid-chat -> "Your answers are saved. Try again." -> resend
  - Person leaves early -> answers kept; returning resumes the chat
```

## Flow 2: Participant connects Muse / Dots

```
Flow: Connect personal agent
Persona: Participant who uses Muse or Dots (intent: Target Customer)
Trigger: Chooses "Connect Muse" or "Connect Dots" on S2
Steps:
  1. S4 -> copies our address -> adds it in their agent
  2. Their agent contacts us -> status "Connected" -> profile filled
  3. -> S5 (same as Flow 1, step 3)
Success outcome: S5 shows the profile the agent shared
Error paths:
  - Agent never connects -> "Check the address, or talk to our agent instead" -> S3
  - After the hour-24 cut-off, if switched off (scope document) -> the option is hidden on S2
```

## Flow 3: Matching and invitation

```
Flow: Matched and invited
Persona: Participant with a complete profile
Trigger: An automatic matching round runs
Steps:
  1. S5 -> placed in a group (3-15 people) -> ticket goes to the approver
  2. S7 (approver) -> picks a venue from the fixed list -> Approve
  3. Invitation sent by the preferred channel (in-app first) -> S6
  4. S6 -> "I'll be there"
Success outcome: S6 confirms time, place and host
Error paths:
  - Not placed this round -> S5 "Not this round, we'll try again" -> after 2 retries, joins the best-fit group as +1
  - "Can't go" -> "We'll find you another group" -> back to S5
```

## Flow 4: Approver approves a meeting

```
Flow: Approve meeting ticket
Persona: The person who approves tickets (intent: stakeholder map)
Trigger: Pending tickets exist after a round
Steps:
  1. S1 -> "I approve meetings" -> S7
  2. S7 -> chooses a venue for a group -> Approve becomes active -> Approve
Success outcome: "Approved. Invitations sent."; the row leaves the list
Error paths:
  - No venue chosen -> Approve stays disabled with the hint "Choose a venue"
  - Save fails -> "Couldn't approve. Try again." -> retry
```

## Information Architecture

```
Participant
  +-- Sign in (S1)
  +-- Connect your agent (S2)
  |     +-- Chat with our agent (S3)
  |     +-- Connect Muse / Dots (S4)
  +-- My status and profile (S5)
  +-- My invitation (S6)
Approver
  +-- Sign in (S1)
  +-- Pending meetings (S7)
```

<!-- Text fallback: the participant area has sign-in, connect-your-agent (with the chat and the Muse/Dots branches), status and profile, and invitation. The approver area has sign-in and the pending meetings list. -->

## Assumptions & Open Questions

None.
