# External Dependency Map

Things outside the team that a Bolt (one build pass over a unit of work) needs, from the contracts (`inception/contract-design/contract-summary.md`) and the cost rule in `aidlc/spaces/default/memory/project.md`.

| Dependency | Owner | Needed by | Lead time | If it slips |
|---|---|---|---|---|
| Anthropic API key (Claude) | Team | B1, B2, B3, B4 | minutes | Fakes for tests; demo blocked without it, so set it up first |
| Free hosting for the web app and database | Team (ask before any paid tier) | B1 | under 1 hour | Run the demo locally with a tunnel |
| Public HTTPS host for the MCP service | Team (ask before any paid tier) | B2 | under 1 hour | Muse/Dots cut-off; demo uses our agent |
| Team members' Muse and Dots accounts | Team members | B2 | already held? | Fallback to our agent |
| Free-tier email service | Team (ask before any paid tier) | B7 | under 1 hour | In-app invitations only |
| Hackathon kit data | In repo (`kit_hackathon_networking/`) | B5 | none | none |
| GitHub Actions (CI) | Team | all (merge gate) | minutes | Run `npm run verify` locally before merging |
