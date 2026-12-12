# Team Allocation

Who builds which Bolt (a Bolt is one build pass over a unit of work, ending in something that runs). There are three people, each with their own folder, to keep merge conflicts rare (team practices in `inception/practices-discovery/team-practices.md`). Every unit stays open on the board, so anyone can take one if plans change. Units are defined in `inception/units-generation/unit-of-work.md`.

| Person | First | Then | Then |
|---|---|---|---|
| Person 1 | B1 U1 walking skeleton (hour 0 to 5-6) | B3 U3 matching | U4 meetings if first free |
| Person 2 | B5 U5 kit mapping with fakes (while U1 builds) | B4 U2 profile agent | B5 U5 finish (datasets, reset) |
| Person 3 | B2 U6 MCP spike with fakes (while U1 builds) | B2 U6 finish and deploy | B7 U7 notifications |
| Whoever frees up first | | | B6 U4 meetings |

## Working Rules

- **Before U1 is merged:** Persons 2 and 3 build only against `src/contracts/` and fakes, then rebase and merge after U1 lands.
- **Each person owns their unit's folder and slots.** Shared files (the schema and `src/contracts/`) change only in small, announced PRs; anyone may change a contract after telling the team.
- **AI help:** every person may use the AI developer to build their unit's code under TDD.
- **Hand-off at the Muse/Dots cut-off:** if U6 isn't working by about half the time, Person 3 turns it off and moves straight to U4/U7.
