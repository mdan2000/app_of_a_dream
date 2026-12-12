# Architecture Decision Records — Domain Design

Decisions behind `components.md`, made against the requirements (`inception/requirements-analysis/requirements.md`), the stories (`inception/user-stories/stories.md`) and team practices (`inception/practices-discovery/team-practices.md`).

## ADR-001: The profile lives in Identity

- **Status:** Accepted (2026-12-12)
- **Context:** Two sources produce a profile: our chat agent and Muse/Dots. Matching needs one consistent view, and 2-3 people must build in parallel within 15-20 hours.
- **Decision:** The participant record in Identity holds the learned profile and channel choice. ProfileAgent and AgentGateway write it through Identity; Matching reads it there (Q1).
- **Consequences:** One source of truth and fewer components. Identity carries more fields and is a shared dependency, so its write interface must be agreed first (Contract Design). Security: profile writes from AgentGateway are limited to the participant behind the link code (NFR6).
- **Alternatives Rejected:** A separate Profiles component (cleaner separation, but one more interface to agree in a short build). Per-agent profile copies (Matching would merge two sources; risk of drift).

## ADR-002: Venues as their own component

- **Status:** Accepted (2026-12-12)
- **Context:** Venues are seeded by DemoData, checked by Matching (a usable venue at or under the cap) and picked by the approver in Meetings.
- **Decision:** A separate Venues component owns Venue and the city + budget lookup (Q2).
- **Consequences:** Three consumers share one small, stable lookup; it is easy to fake in tests. It adds one small component to build.
- **Alternatives Rejected:** Venues inside Meetings (Matching would depend on Meetings synchronously, which deepens the Matching/Meetings coupling). Venues inside DemoData (it would mix demo-only seeding with runtime lookups).

## ADR-003: In-app invitations in Meetings; email and agent delivery in Notifications

- **Status:** Accepted (2026-12-12)
- **Context:** The in-app invitation is a Must and part of the walking skeleton. Email and agent delivery are Shoulds that depend on external services that may fail.
- **Decision:** Meetings creates in-app invitations. Notifications sends email and agent copies when Meetings asks (Q3).
- **Consequences:** The skeleton does not wait on Notifications. External failures stay isolated and are logged (FR8.2). Security and cost: the email service must be free tier, or approved first (NFR3).
- **Alternatives Rejected:** All delivery in Meetings (external failures and retries inside the approval path). All delivery in Notifications (the Must path would depend on the Should component).

## ADR-004: Matching and Meetings talk through in-process events

- **Status:** Accepted (2026-12-12)
- **Context:** Matching forms groups that become tickets. Declines and cancellations must send people back to the pool. A direct two-way call would make a hard dependency cycle, and the two pieces will likely be built by different people.
- **Decision:** In-process events. Matching emits "group formed", which Meetings consumes. Meetings emits "member released" and "meeting cancelled", which Matching consumes (Q4). The event shapes are fixed in Contract Design.
- **Consequences:** Each side can be built and tested alone by firing fake events. The cycle is logical, not a call cycle. Events are in-process, so a crash between emit and handle could lose one event; this is acceptable for a demo, and a reconcile step at the start of each round re-pools anyone whose group or meeting is gone.
- **Alternatives Rejected:** Direct calls both ways (tight coupling and a call cycle). Merging Matching and Meetings (one larger component and less parallel work).

## ADR-005: Deployment topology is not decided here

- **Status:** Accepted (2026-12-12)
- **Context:** Domain Design defines building blocks, not how they are deployed.
- **Decision:** Whether these components ship as one app or several is decided in Units Generation.
- **Consequences:** The components are logical; nothing here assumes separate processes. The in-process events in ADR-004 assume they share a process, which Units Generation must confirm or revisit.
- **Alternatives Rejected:** Fixing a topology now, which would preempt Units Generation with no extra information.
