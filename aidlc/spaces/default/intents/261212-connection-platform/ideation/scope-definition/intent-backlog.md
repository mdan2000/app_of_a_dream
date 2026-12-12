# Intent Backlog — User-Powered Connection Platform

Prioritised with MoSCoW for the 48-hour demo. It comes from the scope document (`scope-document.md`) and draws on the intent statement (`ideation/intent-capture/intent-statement.md`), the feasibility assessment (`ideation/feasibility/feasibility-assessment.md`) and the constraint register (`ideation/feasibility/constraint-register.md`). Items are proto-Units: candidates for the units of work defined later.

## Backlog

| ID | Item | Priority | Depends on | Value / reason | Source |
|---|---|---|---|---|---|
| IB-01 | Sign in for participants and approvers | Must | none | Entry to the journey | Q1 |
| IB-02 | Demo participant pool: kit data plus synthetic data, separate sets for the recorded and live demos | Must | none | Matching needs a crowd to show coverage | feasibility Q5 |
| IB-03 | Our own agent: a conversation that builds a profile (interests/goals, communication style, practical constraints) | Must | IB-01 | Value-first path, and the hour-24 fallback | Q1, Q2, Q7, Q8 |
| IB-04 | Our server that a person's Muse / Dots agent connects to and shares profile data with | Must (cut-off at hour 24) | IB-03 (same profile shape) | A real connection is a must; it is the highest risk | Q1, Q8, feasibility Q10-Q11 |
| IB-05 | Group matching: sizes 3-15 by group needs; 2 retry rounds, then best-fit +1 | Must | IB-02, IB-03 | Core promise; drives the matching-coverage metric | Q3, Q4, Q9, Q10 |
| IB-06 | Meeting ticket per group; a person approves it and picks a venue/host from a fixed list | Must | IB-05 | Human-approved meetings; serves the approver and venue hosts | Q1, Q5, Q11 |
| IB-07a | Invitation in the app | Must | IB-06 | The cheapest channel that completes the journey | Q12 |
| IB-07b | Invitation by email | Should | IB-06 | Preferred-channel choice | Q12 |
| IB-07c | Invitation delivered through the person's agent | Should | IB-04, IB-06 | Preferred-channel choice; shows the agent-to-agent story | Q12 |
| IB-08 | Post-meeting satisfaction feedback | Could | IB-06 | Supports the connection-quality metric | Q1 |
| IB-09 | Venue hosts sign up and offer slots | Won't (this time) | n/a | Replaced by the fixed list | Q11 |
| IB-10 | Sponsors | Won't (pitch only) | n/a | Pitch story only | intent Q10 |
| IB-11 | Subscriptions and payments | Won't (pitch only) | n/a | Revenue argued in the pitch | feasibility assessment |
| IB-12 | Learning from feedback to improve matching | Won't (this time) | n/a | Later | Q1 |
| IB-13 | GDPR consent and data deletion flows | Won't (this time) | n/a | Demo uses simulated data | constraint register C-R1 |

## Dependency Order (critical path)

```
IB-01 --> IB-03 --> IB-05 --> IB-06 --> IB-07a
IB-02 ------------^
IB-03 --> IB-04 (parallel track, cut-off at hour 24) --> IB-07c
```

<!-- Text fallback: sign-in leads to our own agent, which feeds matching together with the demo data pool; matching leads to the ticket and approval, then the in-app invitation. In parallel, the Muse/Dots connection builds on the same profile shape and, if ready, enables invitations through the agent. -->

## Capacity Check

Must items: IB-01 to IB-07a, 7 items. That is the whole critical path for 2-3 people in 48 hours, with one person on IB-04. Should and Could items start only after IB-07a works end to end.

## Assumptions & Open Questions

- [assumption] IB-07a / 07b / 07c are split into Must / Should / Should so the journey completes in 48 hours. The person allowed all three channels (Q12) but did not rank them.
