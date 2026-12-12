# Requirements — User-Powered Connection Platform (MVP demo)

**Builds on:** the intent statement (`ideation/intent-capture/intent-statement.md`), the scope document (`ideation/scope-definition/scope-document.md`), the wireframes and flows (`ideation/rough-mockups/`), and team practices (`inception/practices-discovery/team-practices.md`). Q-numbers refer to `requirements-analysis-questions.md` in this folder. The original notes (`reqs.txt`) were re-read as input.

## Intent Analysis

People struggle to find others they genuinely click with. Today's events are built around organizers and topics, not around who else is in the room, and cost and timing keep people away. The product is **user-powered**: a participant’s **personal agent** tells **DEGE**, the engine’s agent, about the participant. DEGE normally directs follow-up questions to the personal agent. Direct chat with the participant is an exceptional fallback and is discouraged. The platform forms small groups within the person's city whose time, budget and style fit. A person approves each meeting at a real venue, and invitations go out.

The goal of this version is a convincing **demo in about 15-20 hours**, built by 2-3 people working in parallel. It must show the journey end to end: agent → profile → automatic matching that leaves nobody out → approved meeting → invitation. Success is judged on matching coverage, attendance (invitations accepted) and the pitch. Revenue (subscriptions) and sponsors are argued in the pitch only.

Type: new product (greenfield). Scope: multi-component. Complexity: standard, with two high-uncertainty parts: the Muse/Dots connection and LLM-based grouping.

## Functional Requirements

### FR1 — Sign-in and roles

- **FR1.1** A participant signs in with a name and email, with no verification (Q5). Signing in again with the same email returns the same participant and their saved progress.
  - Given a new email, When the participant signs in, Then a participant record is created and S2 (Connect your agent) is shown.
  - Given an email that already has a profile, When they sign in, Then they land on their current step (S3/S4/S5/S6).
  - Given an empty name or a malformed email, When they submit, Then the field is named with the fix and nothing they typed is lost.
- **FR1.2** The approver screen (S7) is open only to approver accounts listed in configuration, each with a password set by the team (Q6, Q12).
  - Given a configured approver email and the right password, When they sign in, Then S7 opens.
  - Given a wrong password or an email that is not an approver, When they try S7, Then access is refused with "Not an approver account" and no ticket data is shown.
- **FR1.3** Every screen offers an EN / ES language switch; the choice persists for the session (wireframes).

### FR2 — Direct chat with DEGE (fallback)

- **FR2.1** A participant who picks "Talk to our agent" chats with DEGE, which uses Claude to collect the profile (scope; Q9 of rough mockups: chat first).
- **FR2.2** A profile is complete when it holds: interests and goals (what connections they seek, what they can help with); communication style (comfort meeting strangers, preferred group size); free time (one or more weekday/weekend × morning/afternoon/evening slots); maximum budget per meeting in whole euros (0 allowed); city (one of Madrid, Barcelona, Valencia, Sevilla) (scope Q2; Q3; Q13).
  - Given all fields are filled, When the agent confirms, Then the profile is marked complete and "See what I learned" leads to S5.
- **FR2.3** Each answer is saved as it is given. Given the participant reloads or returns, When they open the chat, Then the conversation continues from where it stopped.
- **FR2.4** Given the language model fails or takes more than 20 seconds, When a message is sent, Then the chat shows "I lost the connection. Your answers are saved. Try again." and the message can be resent.
- **FR2.5** Given a participant names a city outside the four demo cities, When the agent records it, Then it says the demo currently runs in Madrid, Barcelona, Valencia and Sevilla. The profile is saved but not entered into matching (Q13).

### FR3 — Profile through a personal agent (Muse / Dots via MCP)

- **FR3.1** The platform exposes an MCP server at a public HTTPS address. S4 shows that address with a Copy button and per-agent steps (feasibility; scope).
- **FR3.2** A person's agent hands over a free-text description of the person. Claude turns it into the FR2.2 profile fields (Q4).
- **FR3.3** DEGE asks the personal agent follow-up questions for every field still missing. When all fields are present, the profile is complete (Q4).
- **FR3.4** S4's status changes from "Waiting for your agent..." to "Connected. Your agent shared your profile." within 5 seconds of completion, then S5 opens.
- **FR3.5** The agent's connection is tied to exactly one participant, using a one-time link code shown on S4 that the person gives their agent ([assumption]; see Assumptions).
  - Given a wrong or expired code, When an agent connects, Then no profile is changed and the agent is told the code is invalid.
- **FR3.6** Muse and Dots options can be switched off by one configuration setting. When off, S2 shows only "Talk to our agent" (scope cut-off).

### FR4 — Waiting screen: status, profile and channel (S5)

- **FR4.1** S5 shows "What we learned about you" with each profile field editable inline. A saved edit shows "Saved"; a failed save keeps the last saved value and shows "Couldn't save. Try again." (rough mockups Q3).
- **FR4.2** S5 has an invitation-channel setting: in-app (default), email, or through my agent. "Through my agent" is offered only if the profile came from Muse/Dots (Q7).
- **FR4.3** S5's status line shows one of: "We're finding your group", "Not this round. We'll try again in the next one", or "You're invited!" (with a link to S6). The word "unmatched" is never shown.

### FR5 — Demo participant pool

- **FR5.1** The pool loads the hackathon kit's people who live in Madrid, Barcelona, Valencia or Sevilla, 114 people (Q11, Q13). Each kit row becomes a complete profile marked "simulated", mapped from the kit's answers (connections sought, what they can help with, comfort with networking, hours, willingness to pay, city).
- **FR5.2** The team can load additional synthetic people. Separate named datasets exist for the recorded demo and the live demo, and one command resets the database to a named dataset (feasibility Q5).
- **FR5.3** A kit row with an empty or unreadable answer still loads. The missing field gets a stated default, it is counted in an import report, and no row is skipped silently.

### FR6 — Automatic matching

- **FR6.1** A matching round starts automatically when at least 6 complete, ungrouped profiles are waiting; the number is configurable (Q1). Only one round runs at a time.
- **FR6.2** Hard filters: everyone in a group lives in the same city, shares at least one free-time slot, and has a budget at least as high as the group's budget cap (the lowest maximum in the group) (Q3).
- **FR6.3** Within the hard filters, Claude groups people by interests and communication style into groups of 3-15 people. It writes a one-sentence "why we matched you" reason for each group (Q2; scope Q3, Q9).
- **FR6.4** A person not placed in a round is retried in the next 2 rounds. If still not placed, they join the best-fitting existing group in their city that passes the hard filters, as +1 (scope Q4, Q10). If no group passes the hard filters, they stay waiting with the "Not this round" status, and that is counted in the coverage report.
- **FR6.5** Each group creates one pending meeting ticket with: city, members, the common time slot, the budget cap, and the reason.
- **FR6.6** A person is never in more than one pending or approved group at the same time.
- **FR6.7** Claude's grouping output is checked against the expected shape and the hard filters. If it is malformed or breaks a filter, the round retries once, then falls back to a rule-based grouping. No invalid group is ever saved.
- **FR6.8** After each round, a coverage report records how many eligible people were placed and how many were not, with the reason for each (intent metric: matching coverage).

### FR7 — Ticket approval (S7)

- **FR7.1** S7 lists pending tickets with group size, city, time slot, budget cap and reason, oldest first.
- **FR7.2** The venue dropdown lists only venues in the ticket's city whose price level fits the budget cap. Approve stays disabled until a venue is chosen.
- **FR7.3** Given a venue is chosen, When the approver presses Approve, Then the ticket becomes approved, the meeting gets that venue and host, and invitations are sent (FR8). Pressing Approve twice does not create a second meeting or send invitations twice.

### FR8 — Invitations

- **FR8.1** In-app: S6 shows date and time, venue name and address, and host name only. Other members are not shown (rough mockups Q4).
- **FR8.2** Email (Should): when chosen in FR4.2, the same content is sent by email. If sending fails, the in-app invitation still appears and the failure is logged.
- **FR8.3** Through the agent (Should): when chosen, the invitation is offered to the person's agent through our MCP server. The in-app invitation also appears.
- **FR8.4** S6 offers "I'll be there" and "Can't go". "Can't go" removes the person from that meeting and returns them to the pool for the next round, and the group meets without them (Q8). Both answers count toward the attendance metric.

### FR9 — Venues

- **FR9.1** Each of the four cities has 3-5 made-up venues, each with a name, address, host name and price level in euros per person (Q10, Q13).

## Non-Functional Requirements

- **NFR1 — Matching time:** a round over the full 114-person pool completes in 60 seconds or less ([assumption] target for a live demo).
- **NFR2 — Chat responsiveness:** DEGE replies within 10 seconds for 95% of messages during the demo; the "typing" indicator appears within 1 second.
- **NFR3 — Cost:** Claude usage and hosting for the whole build and demo stay within about USD 20-30. Free options come first, and any paid service or tier is put to the team before use, with its purpose, cost and benefit (project rule).
- **NFR4 — Secrets:** the Claude key, approver passwords and any agent credentials are never committed. They live in environment settings and local `.env` files.
- **NFR5 — Personal data:** simulated people are marked as such. Real data shared by team members' own agents is stored only for the demo and deleted afterwards. Full consent and deletion flows are deferred (constraint C-R1).
- **NFR6 — Untrusted agent content:** text received from Muse/Dots is treated as data. It cannot change the platform's instructions, permissions or other people's profiles.
- **NFR7 — Devices and language:** every screen works on phone (from 360px wide) and desktop, in English and Spanish.
- **NFR8 — Accessibility (best effort):** every action is reachable by keyboard, fields have visible labels, and status is never shown by colour alone.
- **NFR9 — Quality:** TDD, and at least 80% line coverage on core logic (matching, profiles, tickets), checked in CI before merge (team practices).
- **NFR10 — Availability for the demo:** the demo environment redeploys on every merge to `master`, and a quick check after each deploy confirms sign-in and the S7 list load. Changes stop about 2 hours before the demo.

## Constraints

- About 15-20 hours to the demo; 2-3 people building in parallel, each owning their own pieces (team practices). This replaces the 48 hours in earlier documents.
- TypeScript end to end; Claude as the language model (feasibility).
- `master` branch, short pull requests, squash-merge on green CI (team practices).
- Hosting not yet chosen; it must follow the cost rule (NFR3).

## Assumptions

- [assumption] FR3.5: a one-time link code ties an external agent's connection to the right participant. Nothing else in the answers says how to tell which person an agent is speaking for.
- [assumption] NFR1 and NFR2 targets (60 seconds per round, 10-second replies) are set for a live demo. They come from no stated number.
- [assumption] Free-time slots are coarse (weekday/weekend × morning/afternoon/evening), so overlap can be checked simply.
- [assumption] Venue price level is per person in euros, so it can be compared with the budget cap.
- [assumption] The kit's "willingness to pay" and "hours per month for networking" answers are used to derive budget and free time for simulated people. The kit does not hold those fields directly.

## Out of Scope

Post-meeting satisfaction feedback, learning from feedback, venue hosts signing up, sponsors (pitch only), subscriptions and payments (pitch only), GDPR consent and deletion flows, voice conversation and form-first profile (only if time allows), cities other than the four, and verified sign-in for participants (scope document; Q5).

## Open Questions

- The exact hours available (read from "15-2-" as 15-20) and therefore the point at which Muse/Dots is switched off if it isn't working. Proposed: halfway through the available time, not "hour 24".
- Who takes part in the live demo (judges/audience, team members, simulated pool) is still to be decided (feasibility Q9).
- Which hosting and email service to use (to be put to the team with costs).
