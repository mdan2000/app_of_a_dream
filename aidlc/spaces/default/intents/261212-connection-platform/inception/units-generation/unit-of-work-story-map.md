# Unit-of-Work Story Map

**Builds on:** the stories (`inception/user-stories/stories.md`), `unit-of-work.md`, and the screens in `inception/refined-mockups/mockups.md`.

| Story | Units | Directory |
|---|---|---|
| US1.1 | U1 | u1-walking-skeleton |
| US1.2 | U1 | u1-walking-skeleton |
| US2.1 | U2 | u2-profile-agent |
| US2.2 | U6 | u6-agent-gateway |
| US2.3 | U6 | u6-agent-gateway |
| US3.1 | U2 | u2-profile-agent |
| US3.2 | U2 | u2-profile-agent |
| US4.1 | U3 | u3-matching |
| US4.2 | U3 | u3-matching |
| US4.3 | U3 | u3-matching |
| US4.4 | U3 | u3-matching |
| US4.5 | U5 | u5-demo-data |
| US5.1 | U4 | u4-meetings |
| US5.2 | U4 | u4-meetings |
| US6.1 | U4 | u4-meetings |
| US6.2 | U7 | u7-notifications |
| US6.3 | U7; U6 | u7-notifications; u6-agent-gateway |
| US7.1 | U4 | u4-meetings |

## Cross-Unit Rows

- **US6.3:** U7 decides to deliver and calls U6; U6 hands the invitation to the agent.
- **S5 status card:** U2 renders the card. U3 supplies "waiting" / "not this round", and U4 supplies "invited" / "cancelled" (US3.1, US7.1).
- **S7:** U3 builds the city rows; U4 builds the ticket list.

## Screens to Units

| Screen / control | Unit |
|---|---|
| S1 Sign in, header, EN/ES toggle | U1 |
| S2 Connect your agent | U6 (Muse/Dots options), U1 (page shell) |
| S3 Chat | U2 |
| S4 Connect Muse/Dots | U6 |
| S5 Profile, channel, status card | U2 |
| S6 Invitation | U4 |
| S7 City rows, Run a round now, coverage | U3 |
| S7 Ticket list, venue select, Approve | U4 |
| Demo reset command | U5 |

## Implementation Order Within Units

- **U1:** setup and deploy → Identity sign-in → stubs → end-to-end check.
- **U2:** chat engine (fake Claude) → S3 → S5 edit → channel.
- **U3:** filters → grouping with fake Claude → fallback → events → coverage → S7 rows.
- **U4:** Venues → ticket on event → approve → invitation → responses and cancel.
- **U5:** mapping → import report → venues seed → datasets/reset.
- **U6:** link codes → MCP tools → extraction → follow-ups → S2/S4 → invitation endpoint.
- **U7:** email adapter → agent adapter → delivery log.

## Coverage Verification

All 18 stories are assigned. Every unit has at least one row: U1 (2), U2 (3), U3 (4), U4 (4), U5 (1), U6 (3), U7 (2).
