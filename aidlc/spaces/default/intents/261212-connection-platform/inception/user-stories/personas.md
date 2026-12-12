# Personas

Drawn from the requirements (`inception/requirements-analysis/requirements.md`): two kinds of participant and the approver (Q1 of `user-stories-questions.md`).

## P1. Marta, the agent user

| Field | Value |
|---|---|
| Role | Participant whose profile comes from her own Muse or Dots agent |
| Goals | Meet people in her city who match what she is looking for; spend no time filling in forms |
| Pain points | Generic networking events where she knows nobody relevant; repeating her story on every platform |
| Context | Lives in Madrid; uses an AI agent daily; comfortable with tech |
| Tech comfort | High |
| Frequency | Signs up once; checks back when invited |
| Requirements | FR1.1, FR3, FR4, FR8 |

## P2. Rafael, the newcomer without an agent

| Field | Value |
|---|---|
| Role | Participant who builds his profile by chatting with the platform's own agent |
| Goals | Build a network in a city he recently moved to; find people who did a similar career change |
| Pain points | Meetups where everyone already knows each other; asking for favours feels awkward; limited evenings and budget |
| Context | Lives in one of the four demo cities (Madrid, Barcelona, Valencia, Sevilla); no personal AI agent; prefers small groups |
| Tech comfort | Medium |
| Frequency | Signs up once; checks back when invited |
| Requirements | FR1.1, FR2, FR4, FR8 |

## P3. Ana, the approver

| Field | Value |
|---|---|
| Role | Team member who approves meeting tickets, picks venues, and starts a round during the demo |
| Goals | Turn each proposed group into a real meeting quickly; keep the demo moving |
| Pain points | Tickets with no suitable venue; not knowing who was left out |
| Context | Signs in with a configured approver account and password; works on desktop during the demo |
| Tech comfort | High |
| Frequency | Throughout the demo |
| Requirements | FR1.2, FR6.1, FR6.8, FR7, FR9 |

## Relationships and Priority

1. **P2 Rafael**: the primary persona. He is the must-work journey through our own agent and the walking skeleton.
2. **P3 Ana**: required to complete every journey (no meeting without approval).
3. **P1 Marta**: the differentiating story (the agent-to-agent connection). It is high value, but it is the riskiest and has a cut-off.

P1 and P2 end up in the same groups. P3 sees both only as members of a ticket.
