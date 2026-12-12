# User Stories — Story Plan and Questions

## Story Plan (draft)

- **Personas:** drawn from the requirements' users. Who exactly is Q1.
- **Format:** "As a [persona], I want [goal], so that [benefit]", INVEST, with Given/When/Then acceptance criteria and stable IDs (`US{group}.{seq}`, `AC{group}.{seq}.{n}`).
- **Priority:** MoSCoW per story, from the requirements (Musts are the must-work journey; email and agent-delivered invitations are Shoulds).
- **Breakdown:** see Q2. **Granularity:** see Q3.
- **Open requirement findings:** see Q4.

---

## Q1. [Product owner] Personas

A. Three personas: a participant who uses Muse/Dots, a participant without an agent (newcomer in one of the 4 cities), and the approver
B. As A, plus a "demo operator" (a team member who loads and resets the demo data and watches the coverage report)
C. As B, plus the venue host as a persona (receives no screen in the MVP)
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [Product owner] How to break the stories down

A. By journey step: sign in, build profile, wait, matched, approved, invited, decline
B. By persona
C. By feature area, matching the requirement groups (sign-in, our agent, Muse/Dots, waiting screen, demo pool, matching, approval, invitations, venues); easiest to split between people and to trace
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [Product owner] Story size

A. Small: about one story per requirement detail (roughly 25-30 stories)
B. Medium: a few stories per feature area, each with several criteria (roughly 15-20 stories)
C. Large: one story per feature area (about 9 stories)
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q4. [Product owner] Gaps left open at Requirements

You approved the requirements with 8 review findings left open. Examples: rounds may never run once the pool drains, a 0-euro budget may have no venue, "+1" can push a group past 15 or into an already approved meeting, and there is no rule for turning the kit's answers into a budget and free time. Stories need testable criteria for these.

A. Write my proposed defaults into the stories as acceptance criteria, marked as proposals you can change: a hidden "run a round now" control for the demo operator, the threshold counted per city, at least one free venue per city, "+1" only into pending groups below 15, a meeting below 3 attendees goes back to the pool, the earliest shared time slot, and a stated kit-mapping table
B. Keep the stories strictly to the approved requirements and leave the gaps open
C. Decide each gap with me one by one now
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Personas: three. A participant who uses Muse/Dots, a newcomer without an agent, and the approver (Q1)
- Stories broken down by journey step: sign in, build profile, wait, matched, approved, invited, decline (Q2)
- Medium stories, about 15-20 in total, each with several Given/When/Then criteria (Q3)
- The open requirement gaps get proposed defaults as acceptance criteria, marked as proposals. Since there is no demo-operator persona (Q1), the "run a round now" control sits on the approver's screen (Q4):
  - a "Run a round now" control on the approver screen, and the 6-person threshold counted per city
  - at least one free (0 euro) venue in each city
  - "+1" joins only a pending group with fewer than 15 members
  - a meeting that drops below 3 attendees goes back to the pool
  - the ticket uses the earliest shared time slot
  - a stated table for turning the kit's answers into a budget and free time

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
