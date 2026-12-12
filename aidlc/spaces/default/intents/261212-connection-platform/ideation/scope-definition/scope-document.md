# Scope Document — User-Powered Connection Platform (48-hour MVP)

**Builds on:** the intent statement (`ideation/intent-capture/intent-statement.md`), the feasibility assessment (`ideation/feasibility/feasibility-assessment.md`) and the constraint register (`ideation/feasibility/constraint-register.md`). Answers referenced as Q1-Q12 are from `scope-definition-questions.md`.

## Minimum Viable Scope

The demo must show one working journey, end to end (Q1):

> A person signs in and connects an agent, which builds their profile. The platform forms groups that include everyone. A meeting ticket is created for each group, and a person approves it with a venue and host. Every participant is invited by the channel they prefer.

That journey covers the intent's core problem: people are matched by who they would click with, not by an organizer's topic. It is measurable against two of the intent's success metrics: matching coverage, and attendance (as invitations accepted).

## In Scope (must work in the demo)

| Capability | Boundary | Source |
|---|---|---|
| Sign in | Participants and the person who approves tickets can sign in | Q1 |
| Connect an agent → profile | Our own agent (a conversation with Claude) builds a profile. A real Muse or Dots agent connects to our server and shares what it knows | Q1, Q7, feasibility Q10-Q11 |
| Profile contents | Interests and goals (connections sought, what they can help with), communication style (comfort with strangers, preferred group size), practical constraints (free time, budget, location) | Q2 |
| Group matching | Group size set by the group's needs, between 3 and 15 people | Q3, Q9 |
| Nobody left out | An unmatched person is retried in 2 more matching rounds, then joins the best-fitting group as +1. In the demo, a round can be triggered by hand | Q4, Q10 |
| Meeting ticket and approval | A ticket is created per group. A person approves it and picks a venue/host from a small fixed list we prepare | Q1, Q5, Q11 |
| Invitation | Sent by the participant's preferred channel: in the app, email, or through their agent. All three are allowed | Q6, Q12 |
| Demo data | A mix of the hackathon kit, new synthetic data, and separate sets for the recorded and live demos | feasibility Q5 |

## Out of Scope for the MVP

| Item | Treatment | Source |
|---|---|---|
| Post-meeting satisfaction feedback | Not in the must-work set; a nice-to-have if time remains | Q1 |
| Learning from feedback to improve matching | Later | intent Initial Scope Signal, Q1 |
| Venue hosts signing up and offering slots themselves | Later; the fixed list replaces it | Q11 |
| Sponsors | Pitch only | intent Q10 |
| Subscriptions and payments | Pitch only; revenue is argued, not built | intent Success Metrics, feasibility assessment |
| GDPR consent and deletion flows | Later; the demo uses simulated data | constraint register C-R1 |

## Decision Points and Deadlines

| Deadline | What happens | Source |
|---|---|---|
| Hour 24 of 48 | If the real Muse/Dots connection is not working, the demo switches to our own agent (or Claude with our server added), and Muse/Dots is presented as the next step | Q8 |
| Hour 48 | Final demo / pitch | feasibility Q1, intent Q7 |

## Sequencing

**Value first, connection in parallel** (Q7). Most of the team builds the full journey on our own agent. One person works on the Muse/Dots connection from the start until the hour-24 cut-off.

## Value Stream Map

```
[Person + their agent] --> Profile built --> Matching round(s) --> Group formed
        --> Ticket created --> Approved (venue/host picked) --> Invitation (preferred channel)
        --> [Meeting: new connection]
```

<!-- Text fallback: the value flows from a person and their agent to a built profile, through matching rounds to a formed group, then a ticket that a person approves with a venue and host, then an invitation by the preferred channel, ending in the meeting where the connection is made. -->

## Assumptions & Open Questions

- [assumption] The invitation channels are built in this order: in the app first, then email, then through the agent. The person allowed all three (Q12), and 48 hours may not fit all three. This order is my proposal for the team to confirm.
- Open: who takes part in the live demo is still to be decided (feasibility Q9).
