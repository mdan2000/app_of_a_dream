# Bolt Plan

A **Bolt** is one build pass over a piece of the work that ends in something that runs. Here each Bolt is one unit of work (`delivery-planning-questions.md`).

**Builds on:** the requirements (`inception/requirements-analysis/requirements.md`), the stories (`inception/user-stories/stories.md`), the mockups (`inception/refined-mockups/mockups.md`), the components (`inception/domain-design/components.md`), the units, their dependencies and the story map (`inception/units-generation/unit-of-work.md`, `unit-of-work-dependency.md`, `unit-of-work-story-map.md`), the contracts (`inception/contract-design/contract-summary.md`) and team practices (`inception/practices-discovery/team-practices.md`). Team practices apply to every Bolt: TDD, 80% coverage on core logic, short PRs to `master` squash-merged on green CI, and deploy on merge.

Time budget: about 15-20 hours. Hours below are from the start of the build.

## Sequence

| # | Bolt | Owner | Starts | Target done |
|---|---|---|---|---|
| B1 | U1 u1-walking-skeleton (**walking skeleton**) | Person 1 | hour 0 | hour 5-6 |
| B2 | U6 u6-agent-gateway | Person 3 | spike from hour 0; merges after B1 | cut-off at about half the time |
| B3 | U3 u3-matching | Person 1 | logic with fakes from hour 0 (Person 1 after B1) | hour ~10 |
| B4 | U2 u2-profile-agent | Person 2 | after B1 | hour ~9 |
| B5 | U5 u5-demo-data | Person 2 | mapping from hour 0; merges after B1 | hour ~11 |
| B6 | U4 u4-meetings | whoever frees up first | after B1 | hour ~12 |
| B7 | U7 u7-notifications | Person 3 | after B2 and B6 | hour ~14 |

The order respects the unit DAG: every Bolt after B1 depends only on U1, and U7 needs U4 and U6. Changes stop about 2 hours before the demo.

---

## B1 — U1 walking skeleton (walking skeleton: a minimal version that runs the whole way through, built first)

- **Includes:** project setup and deploy, the whole schema and `src/contracts/`, Identity (sign-in, approver password), the event bus, screen shells with slots, and crude stubs (chat, naive one-city round, one venue, plain invitation).
- **Proves:** the web app, database, Claude call, event bus and deploy pipeline connect end to end.
- **Definition of Done:** on the deployed demo environment, a person signs in, gives a few profile answers, a round groups them with seeded people, the approver approves with the venue, and the in-app invitation appears. `npm run verify` passes. The contracts in `src/contracts/` are merged.
- **Confidence hypothesis:** if this works by hour 5-6, the architecture holds and the three people can build in parallel without blocking each other.
- **Demo:** the skeleton journey, clicked through on the deployed URL.

## B2 — U6 agent gateway (Muse/Dots)

- **Proves:** a real Muse or Dots agent can connect to our MCP server and hand over a profile.
- **Definition of Done:** the MCP service is deployed at a public HTTPS address, a team member's real Muse or Dots completes a profile through a link code, S4 shows "Connected", and the switch-off setting hides the option.
- **Confidence hypothesis:** the reports that these agents can connect outward to MCP hold. If not by the cut-off, the demo uses our own agent.
- **Demo:** a team member's agent introduces them live.

## B3 — U3 matching

- **Proves:** groups of 3-15 form per city within the hard filters, and nobody is left out.
- **Definition of Done:** per-city automatic rounds plus "Run a round now", Claude grouping with validation and fallback, 2 retries then +1, events wired, coverage report on S7, a 114-person round within 60 seconds, 80% coverage.
- **Confidence hypothesis:** at least 95% of eligible kit people are placed.
- **Demo:** run a round for Madrid and show the coverage line.

## B4 — U2 profile agent

- **Proves:** a newcomer with no agent builds a full profile by chat.
- **Definition of Done:** S3 chat over 5 parts with progress, the timeout error and the out-of-area message; S5 edit and channel picker.
- **Confidence hypothesis:** a profile is completed in under 3 minutes of chat.
- **Demo:** a judge or teammate chats live.

## B5 — U5 demo data

- **Proves:** the demo starts from a known state every time.
- **Definition of Done:** 114 kit people imported with the mapping table and an import report, 3-5 venues per city including a 0 € one, and `npm run demo:reset <dataset>` working for the recorded and live datasets.
- **Confidence hypothesis:** reset plus import completes in under a minute.
- **Demo:** reset, then show the pool counts per city.

## B6 — U4 meetings

- **Proves:** groups become approved meetings and invitations, and declines recycle people.
- **Definition of Done:** tickets from "group formed", the S7 ticket list with venue select and idempotent approve, the S6 invitation (time, place, host), accept/decline, cancel below 3, attendance counts.
- **Confidence hypothesis:** approving a ticket shows invitations to every member within 5 seconds.
- **Demo:** approve a Madrid group and open a member's invitation.

## B7 — U7 notifications

- **Proves:** invitations reach people outside the app.
- **Definition of Done:** email via a free-tier service (cost rule), agent delivery through U6, a delivery log, and no blocking of in-app on failure.
- **Confidence hypothesis:** an email invitation arrives within a minute.
- **Demo:** an invitation email on a phone.
