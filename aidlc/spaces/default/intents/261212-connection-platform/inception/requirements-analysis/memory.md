<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
- 2026-12-12T11:10:00Z — counted kit people per city to expose the strict-city vs nobody-left-out conflict; person chose top-4 cities (114 people). FR6.4 still allows a person to stay waiting if no group passes hard filters, reported in coverage rather than hidden.
- 2026-12-12T11:10:00Z — dropped "Group: N people" from the invitation (rough-mockups R-03) to honour "time and place only"; kept host name.

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
