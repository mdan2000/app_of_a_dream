# Risk and Sequencing Rationale

A Bolt is one build pass over a unit of work, ending in something that runs. A walking skeleton is a minimal version that runs the whole way through, built first.

**Heuristic:** walking skeleton first (Cockburn), then **risk first** (Boehm), chosen in `delivery-planning-questions.md` Q2. Order follows the unit DAG (`inception/units-generation/unit-of-work-dependency.md`) with no deviation from topological order.

## Why This Order

1. **B1 skeleton first.** Every other unit depends on U1's schema, contracts and deploy. Proving the whole path early, by hour 5-6, removes the integration risk that would otherwise surface at the end.
2. **B2 U6 next (risk first).** The real Muse/Dots connection is the least certain item (feasibility risk R1) and has a cut-off. Starting it at hour 0 as a spike gives the most time to learn whether it works, and a clean fallback if it doesn't.
3. **B3 U3 next (risk first).** Matching is the hardest logic and carries the core promise (nobody left out, 95% target). Starting the logic at hour 0 with fakes leaves room to tune the kit mapping and filters.
4. **B4 U2 and B5 U5** carry lower risk but are needed for the demo journey and the data.
5. **B6 U4** is well understood (tickets, approve, invite). Whoever finishes first picks it up.
6. **B7 U7** comes last: it is a Should and depends on U4 and U6.

## Top Risks Tracked

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| U1 late, blocking everyone | Medium | High | Crude stubs only; others work on contracts with fakes in the meantime |
| Muse/Dots cannot connect | High | High | Spike from hour 0; cut-off at about half the time; fallback to our agent |
| Coverage under 95% on kit data | Medium | Medium | Check the mapping against all 114 rows early in U3/U5 |
| TDD + 80% coverage too slow for 15-20 h | Medium | Medium | Coverage counts core logic only; keep units small |
| Merge conflicts in shared files | Medium | Medium | U1 owns the schema and shells; slots per unit |
