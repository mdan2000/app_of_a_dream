# Domain Design — Questions

Context: from the requirements (`inception/requirements-analysis/requirements.md`) and the stories (`inception/user-stories/stories.md`), the draft building blocks are:

- **Identity**: participants, approver accounts and sign-in
- **ProfileAgent**: our own chat agent
- **AgentGateway**: the server that Muse/Dots connect to, with its link codes
- **Profiles**: the learned profile and channel choice
- **DemoData**: the kit import, datasets and reset
- **Matching**: rounds, groups and the coverage report
- **Meetings**: tickets, approval, venues and attendance
- **Notifications**: invitation delivery
- **WebApp**: the screens

Four boundary choices decide how cleanly 2-3 people can work in parallel.

---

## Q1. [Architect] Who owns the participant's profile

Both our chat agent and the Muse/Dots gateway produce a profile.

A. A separate Profiles component owns the Profile. Our agent and the gateway both write through it, and Matching reads from it
B. Each agent component keeps its own profile copy, and Matching reads both
C. Profiles is merged into Identity (the participant record holds the profile)
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Q2. [Architect] Who owns venues

A. Meetings owns venues (the approver picks them there); DemoData only seeds them
B. A separate Venues component
C. DemoData owns venues
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q3. [Architect] Invitation delivery

A. A separate Notifications component delivers in-app, email and through-the-agent invitations; Meetings asks it to send
B. Meetings sends invitations itself
C. In-app inside Meetings; email and agent delivery in Notifications
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Q4. [Architect] How Matching and Meetings talk

Matching forms groups, which become tickets in Meetings. A decline or a cancelled meeting sends people back to Matching's pool.

A. In-process events both ways: Matching emits "group formed" and Meetings creates the ticket; Meetings emits "member released" / "meeting cancelled" and Matching puts people back in the pool
B. Direct calls both ways (Matching calls Meetings to create a ticket; Meetings calls Matching to release people)
C. Merge Matching and Meetings into one component
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- The profile is merged into Identity: the participant record holds the learned profile and channel choice. Our agent (ProfileAgent) and the Muse/Dots gateway (AgentGateway) both write it through Identity, and Matching reads it from there (Q1)
- Venues are a separate component; DemoData only seeds them (Q2)
- Invitations: in-app invitations live in Meetings; email and through-the-agent delivery live in Notifications (Q3)
- Matching and Meetings talk through in-process events: "group formed" creates a ticket; "member released" and "meeting cancelled" put people back in the pool (Q4)
- Resulting building blocks: Identity, ProfileAgent, AgentGateway, DemoData, Venues, Matching, Meetings, Notifications, WebApp

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
