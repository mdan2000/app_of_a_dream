# Constraint Register — User-Powered Connection Platform

Constraints that bound the product in `ideation/intent-capture/intent-statement.md`, from the answers in `feasibility-questions.md`.

## Technical

| ID | Constraint | Source | Impact |
|---|---|---|---|
| C-T1 | TypeScript end to end | Q3 | One language for frontend, backend and MCP server |
| C-T2 | Claude (Anthropic API) is the language model for our agent and for matching | Q8 | Provider is fixed; cost counts against the budget (C-B1) |
| C-T3 | A real connection to the person's own agent (Muse and Dots, in parallel) is required, through an MCP server we publish | Q10, Q11 | Needs a public HTTPS endpoint, possibly OAuth (Muse), and a ChatGPT plugin (Dots) |
| C-T4 | Demo data is a mix of the hackathon kit, new synthetic data, and separate sets for the recorded and live demos | Q5 | Data preparation is part of the build |

## Organisational

| ID | Constraint | Source | Impact |
|---|---|---|---|
| C-O1 | 48 hours or less until the final demo | Q1 | Hard deadline; anything not demoable is cut |
| C-O2 | 2-3 people, mostly developers | Q2 | No dedicated designer; UI stays simple |
| C-O3 | The team decides scope and priority together | intent Q6 | Cuts need quick team agreement |
| C-O4 | Outcome is a final demo / pitch | intent Q7 | A working flow and a clear story count most |

## Budget

| ID | Constraint | Source | Impact |
|---|---|---|---|
| C-B1 | Free options preferred; AWS acceptable up to about $20-30 total | Q7 | Hosting and API spend are capped |
| C-B2 | Every paid choice goes to the team first, with its purpose, cost and value | Q7 | A decision point before any spend |

## Regulatory

| ID | Constraint | Source | Impact |
|---|---|---|---|
| C-R1 | GDPR applies to the real product (personal data of people in Spain/EU); deferred for the demo, which uses simulated data | Q6 | Consent and deletion are left for later |
| C-R2 | Real personal data reaches us when a team member connects their real Muse/Dots | Q6, Q10 | Keep it minimal; delete it after the demo |

## Assumptions & Open Questions

None.
