# RAID Log — User-Powered Connection Platform

Risks, assumptions, issues and dependencies for delivering the product in `ideation/intent-capture/intent-statement.md` as a 48-hour demo.

## Risks

| ID | Risk | Likelihood | Impact | Mitigation | Source |
|---|---|---|---|---|---|
| R1 | A real Muse/Dots connection cannot be made in time (no confirmed integration route) | High | High: it's a must for the demo | Attempt it first, as a time-boxed spike; agree a cut-off and a fallback early (see I1) | Q4, Q10, Q11, Q12 |
| R2 | Trying Muse and Dots in parallel splits a 2-3 person team | Medium | High | One person owns the connection work; the others build the core flow | Q2, Q11 |
| R3 | Scope exceeds 48 hours | High | High | Cut to one end-to-end flow; revenue and sponsors are pitch only | Q1, intent Q8/Q10 |
| R4 | Preparing several datasets (kit, synthetic, recorded, live) eats build time | Medium | Medium | Start from the kit; add synthetic data only where the demo needs it | Q5, Q9 |
| R5 | Matching leaves someone without a group, breaking the coverage goal | Medium | Medium | Add an explicit "nobody left out" fallback rule in the matching | intent Success Metrics |
| R6 | Spend goes over the ~$20-30 cap (hosting, Claude usage) | Low | Medium | Prefer free tiers; take every paid choice to the team first | Q7, Q8 |
| R7 | Real personal data from a team member's agent is kept beyond the demo | Low | Medium | Minimal fields; delete after the demo | Q6 |
| R8 | Kit figures are presented as real statistics in the pitch | Medium | Medium | Label them as simulated, as the kit itself requires | Q5 |

## Assumptions

| ID | Assumption | Validate by | Source |
|---|---|---|---|
| A1 | Muse can connect to a custom MCP server given its URL (third-party report) | The first hours of the connection spike | Q11 |
| A2 | Dots can use an MCP server through a ChatGPT plugin (unverified even by the source) | The first hours of the connection spike | Q11 |
| A3 | A free hosting option can expose the public HTTPS endpoint the MCP server needs | Hosting choice (taken to the team) | Q7, Q11 |

## Issues

| ID | Issue | Owner | Source |
|---|---|---|---|
| I1 | No fallback is defined if the real agent connection fails by a cut-off | Team (decides together) | Q12, intent Q6 |
| I2 | Who takes part in the live demo is not decided | Team | Q9 |

## Dependencies

| ID | Dependency | Source |
|---|---|---|
| D1 | Team members with working Muse and Dots accounts | Q10, Q11 |
| D2 | Anthropic API access (Claude) | Q8 |
| D3 | A host for a public HTTPS endpoint | Q7, Q11 |
| D4 | The hackathon data kit (`kit_hackathon_networking/`) | Q5 |

## Assumptions & Open Questions

- [assumption] Assumptions A1-A3 above stay unverified until the connection spike and the hosting choice.
- Open: I1 and I2 above.
