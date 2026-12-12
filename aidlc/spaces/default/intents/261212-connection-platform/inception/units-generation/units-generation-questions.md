# Units Generation — Questions

Context: 9 components (`inception/domain-design/components.md`), 2-3 developers, about 15-20 hours, walking skeleton first, each person owns their own units and merges by short PRs to `master` (team practices). ADR-004 assumes Matching, Meetings and Notifications run in one process.

---

## Q1. [Architect] How the product is deployed

A. One TypeScript web app (for example Next.js) that serves the screens, the API and the MCP endpoint for Muse/Dots, plus one database: a single deployable
B. A web app plus a separate small MCP server service for Muse/Dots (two deployables, shared database)
C. Separate services per component
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q2. [Architect] The proposed split into units (decomposition plan)

Proposed plan, built by feature area so each person owns their own folder:

| Unit | Kind | What it builds | Depends on |
|---|---|---|---|
| U1 u1-walking-skeleton | service | App shell, database, Identity (sign-in, approver login, profile store), EN/ES, a crude chat, a naive one-city round, ticket approval with a fixed venue, in-app invitation: the end-to-end slice | none |
| U2 u2-profile-agent | service | Full Claude chat agent (S3), profile review/edit and channel setting (S5) | U1 |
| U3 u3-matching | service | Real rounds per city, hard filters, Claude grouping with fallback, retries / +1, "Run a round now", coverage report | U1 |
| U4 u4-meetings | service | Tickets, approval with venue lookup (Venues), invitation and attendance, decline/cancel events (S6, S7) | U1 |
| U5 u5-demo-data | service | Kit import with the mapping table, venues seed, datasets, reset | U1 |
| U6 u6-agent-gateway | service | MCP server for Muse/Dots, link codes, extraction and follow-ups, switch-off (S4) | U1 |
| U7 u7-notifications | service | Email and through-the-agent invitation delivery | U4, U6 |

After U1, units U2-U6 have no dependency on each other, so 2-3 people can build them in parallel. Their shared interfaces are fixed in Contract Design next.

A. Approve this plan
B. Coarser: merge into 4 units (skeleton; agents = U2+U6; matching+meetings = U3+U4; demo data+notifications = U5+U7)
C. Finer: split further (please say where)
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Deployment: two deployables sharing one database. The web app holds the screens, the API, Identity, ProfileAgent, Venues, DemoData, Matching, Meetings and Notifications, so the in-process events of ADR-004 stay inside one process. A separate small MCP server service (AgentGateway) serves Muse/Dots (Q1)
- Units, as proposed (Q2):
  - U1 u1-walking-skeleton first
  - then, in parallel: U2 u2-profile-agent, U3 u3-matching, U4 u4-meetings, U5 u5-demo-data, U6 u6-agent-gateway
  - U7 u7-notifications after U4 and U6
- All units are of kind service. U6 is the separately deployed MCP service; the others ship inside the web app

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
