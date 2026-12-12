# Units of Work

**Builds on:** the components (`inception/domain-design/components.md`) and decisions (`inception/domain-design/decisions.md`), the requirements (`inception/requirements-analysis/requirements.md`), the stories (`inception/user-stories/stories.md`), and the screens in `inception/refined-mockups/mockups.md` and `interaction-spec.md`. The plan was approved in `units-generation-questions.md` (Q1: web app + separate MCP service; Q2: 7 units).

## Deployment Model

Two deployables share one database:

- **Web app** (TypeScript, for example Next.js). It runs Identity, ProfileAgent, Venues, DemoData, Matching, Meetings, Notifications and WebApp. The in-process events between Matching and Meetings (ADR-004) stay inside this one process.
- **MCP service** (TypeScript). It runs AgentGateway for Muse/Dots. It reads and writes the participant profile and its own link records in the shared database. The web app calls it over HTTP to deliver invitations through an agent.

## Units

| Unit ID | Directory | Kind | Deploys in | Size | Components |
|---|---|---|---|---|---|
| U1 | u1-walking-skeleton | service | web app | L | Identity, WebApp shell (+ crude stubs of ProfileAgent, Matching, Venues, Meetings) |
| U2 | u2-profile-agent | service | web app | M | ProfileAgent, WebApp S3/S5 |
| U3 | u3-matching | service | web app | L | Matching, WebApp S7 city rows |
| U4 | u4-meetings | service | web app | M | Meetings, Venues, WebApp S6/S7 tickets |
| U5 | u5-demo-data | service | web app (CLI) | S | DemoData |
| U6 | u6-agent-gateway | service | MCP service | L | AgentGateway, WebApp S2/S4 |
| U7 | u7-notifications | service | web app | S | Notifications |

## U1 — u1-walking-skeleton

- **Description:** The smallest working end-to-end slice, deployed early. It is the base every other unit builds on.
- **Responsibilities:**
  - Project setup: repository layout, TypeScript strict mode, Prettier/ESLint, Vitest, a database schema with migrations, environment config, and a deploy to the demo environment.
  - Identity in full: participant sign-in and resume (S1), approver sign-in with a configured password, participant record including profile fields, EN/ES toggle and app shell.
  - **Crude stubs** proving the path, each replaced by its owning unit: a minimal chat that saves a few profile fields (U2 replaces it), a naive single-city round (U3), one hard-coded venue with approve on a bare S7 (U4), and a plain in-app invitation (U4).
  - The in-process event bus used between Matching and Meetings, with the event names fixed in Contract Design.
- **Builds screens:** S1, app header and language toggle, bare versions of S3/S5/S6/S7.
- **Notes:** Skeleton-on: this is the first unit in the DAG and must run end to end alone (sign in → profile → round → approve → invitation). Its stubs sit behind the interfaces from Contract Design, so U2-U4 replace them without touching U1 code.

## U2 — u2-profile-agent

- **Description:** Our own Claude chat agent and the participant's profile screen.
- **Responsibilities:** The ChatPanel (S3) with progress over 5 parts, saving each answer, the timeout error and the out-of-area message. The S5 profile review and edit, channel picker and status card. It writes through Identity.
- **Builds screens:** S3 and S5 in full.
- **Notes:** Claude is replaced by a fake in tests. Edits made while in a pending group apply from the next round.

## U3 — u3-matching

- **Description:** Automatic per-city rounds, grouping, the nobody-left-out fallback and coverage.
- **Responsibilities:** The per-city threshold (6, configurable) and "Run a round now". Hard filters: city, a shared slot, and a venue at or under the cap (checked through Venues). Claude grouping into 3-15 with validation, retry and rule-based fallback. Pool, 2 retries, then best-fit +1 into a pending group under 15. Emitting "group formed" with the earliest shared slot. Handling "member released" and "meeting cancelled". The coverage report. A 60-second target over 114 people.
- **Builds screens:** S7 city rows (waiting, placed/eligible, coverage, Run a round now) and the S5 status values (waiting / not this round).
- **Notes:** The core algorithm, counted toward the 80% coverage floor.

## U4 — u4-meetings

- **Description:** Tickets, venues, approval, invitations and attendance.
- **Responsibilities:** Venues (records, lookup by city and cap). A ticket on "group formed". The S7 pending list, venue select, idempotent approve and "Already approved". In-app invitations on S6 showing time, place and host only. "I'll be there" / "Can't go", where a decline emits "member released" and fewer than 3 remaining cancels the meeting and emits "meeting cancelled". Attendance counts. Asking Notifications for email and agent copies.
- **Builds screens:** S6, the S7 ticket list, and the S5 "You're invited!" and "cancelled" statuses.

## U5 — u5-demo-data

- **Description:** The demo participant pool and reset.
- **Responsibilities:** Import the kit's 114 people in Madrid, Barcelona, Valencia and Sevilla using the US4.5 mapping table. Defaults and an import report. Seed 3-5 venues per city, including a 0 € venue. Named datasets for the recorded and live demos. A reset command.
- **Builds screens:** none. It runs as a CLI (`npm run demo:reset <dataset>`).

## U6 — u6-agent-gateway

- **Description:** The MCP service that Muse/Dots connect to.
- **Responsibilities:** A public HTTPS MCP endpoint with tools to introduce a person, answer follow-up questions and receive an invitation. One-time link codes. Claude extraction from a free-text description. Follow-up questions. Agent text treated as data only. A switch-off setting. An HTTP endpoint the web app calls to queue an invitation for a connected agent.
- **Builds screens:** S2 (the Muse/Dots options and their hiding) and S4 (address, code, status).
- **Notes:** The highest-risk unit, with a cut-off. If it is switched off, the demo still works through U2.

## U7 — u7-notifications

- **Description:** Invitation copies by email and through the person's agent.
- **Responsibilities:** Send email through a free-tier service (the cost rule applies). Call U6 for agent delivery. A delivery log. A failure never blocks the in-app invitation.
- **Builds screens:** none.
