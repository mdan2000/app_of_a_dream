# Contract Design — Questions

Context: 7 units, deployed as a web app plus an MCP service sharing one database (`inception/units-generation/unit-of-work.md`). These contracts let 2-3 people build U2-U6 at the same time. Three choices are open, including two left over from the units review (schema and screen ownership, the S4 path, and who deploys the MCP service).

My defaults for the other open points, written into the contracts unless you object at the gate:
- A "profile completed" event from Identity triggers Matching's per-city threshold check.
- A "meeting approved" event goes from Meetings to Matching, so Group status follows the ticket status, which Meetings owns.
- Meetings calls a `NotificationsPort` interface that U7 implements; U4 uses a fake until then.
- Reset works through a table registry in U1, which every unit's tables are listed in.
- Every approve and run-round endpoint checks the approver session through Identity.

---

## Q1. [Architect] Who owns the database schema and the shared screens

A. U1 owns the whole database schema (every table, one migration set) and the page shells of S2/S5/S7 with named slots. Each later unit fills only its own slots and writes only its own tables
B. Each unit adds its own tables and migrations, and its own sections inside shared pages
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [Architect] How the web app reaches the Muse/Dots service, and who deploys it

S4 shows a link code and connection status; invitations can go out through the agent.

A. The web app reads and writes the AgentLink table directly in the shared database for S4. It calls the MCP service over HTTP only to queue invitations for agents. U6 deploys the MCP service
B. The web app talks to the MCP service over HTTP for everything (link code, status, invitations). U6 deploys it
C. As A, but U1 deploys both apps
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [Architect] Changing a contract once work has started

A. Contracts are frozen after this stage. Additive fields are always safe, because consumers ignore unknown fields. A breaking change needs a quick team agreement and a PR that updates `contract-summary.md`
B. Anyone may change a contract and tells the team
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Consolidated Summary Confirmation

- Schema and screens: U1 owns the whole database schema (all tables, one migration set) and the page shells of S2/S5/S7 with named slots. Each later unit fills only its own slots and writes only its own tables (Q1)
- Muse/Dots link: the web app reads and writes the AgentLink table directly for S4. The web app calls the MCP service over HTTP only to queue invitations for agents. U6 deploys the MCP service (Q2)
- Contract changes: anyone may change a contract and tells the team (Q3)
- Defaults written into the contracts (you did not object):
  - "profile completed" triggers the matching threshold check
  - "meeting approved" keeps group status in step with ticket status
  - Meetings calls a NotificationsPort that U7 implements
  - reset works through a table registry in U1
  - approve and run-round check the approver session

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
