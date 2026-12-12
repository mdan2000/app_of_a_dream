<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-12-12T10:40:00Z — read "real connection is a must" plus the web evidence as "we publish an MCP server their agent connects to"; confirmed with the person in Q11.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->
- 2026-12-12T10:40:00Z — support agents (AWS platform, compliance) were not brought in separately; their cloud/cost and GDPR views are folded into the assessment, since collaborators are off for this work.

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
- 2026-12-12T10:40:00Z — fallback for the agent connection (Q12) and live-demo participants (Q9) remain open; Scope Definition should force a decision on the fallback.
