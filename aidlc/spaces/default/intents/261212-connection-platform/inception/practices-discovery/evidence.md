# Practices Discovery Evidence

Lead: `aidlc-pipeline-deploy-agent`, working alone. No support agents were dispatched
and no contribution files exist. Project type: greenfield. This file records what the
lead inspected, what it inferred, what the interview decided, and what is still
uncertain.

## What Was Inspected

| Source | What it showed |
|---|---|
| `aidlc/spaces/default/memory/org.md`: `## Way of Working`, `## Walking Skeleton`, `## Testing Posture`, `## Deployment`, `## Code Style` | Framework defaults: trunk-based on `main` with squash-merge and changes by pull request; walking skeleton when the scope has `skeleton: on`; test-after, with an 80% line-coverage floor and CI before merge for `mvp`; deploy on merge to staging, production behind manual approval; defer to Prettier/ESLint configuration. Used as suggested answers only. |
| `aidlc/spaces/default/memory/team.md` | All sections empty: no affirmed team practice, so this is a first run, not a re-run. |
| `aidlc/spaces/default/memory/project.md` | Only `## Corrections` has content: free options first, AWS up to about 20-30 USD, ask before any paid choice. Applied to Deployment. |
| `.claude/scopes/aidlc-mvp.md` | `skeleton: on`, so the walking-skeleton ceremony applies to this intent. |
| Git repository | Current branch `master`; `origin/HEAD` points to `origin/master`; remote on GitHub; three commits (`b5a30f6`, `cd4530c`, `a75a84c`), all made directly on `master`; no other branches, no tags. HEAD is `a75a84c`. |
| Repository root | No application code, no `package.json`, `tsconfig.json`, `.prettierrc`, ESLint config, CI configuration (`.github/workflows/`), deployment configuration or tests. |
| `kit_hackathon_networking/` | Hackathon data kit only (CSV, JSON, `.xlsx`, `LEEME.md`, `prompt_entrevista.txt`). Demo input data; it says nothing about how the team works. |
| Upstream ideation artifacts: `ideation/intent-capture/intent-statement.md`, `ideation/feasibility/constraint-register.md`, `ideation/scope-definition/scope-document.md` | Originally 48 hours to the demo (C-O1, now superseded, see below); 2-3 people (C-O2); TypeScript end to end (C-T1); Claude as the model (C-T2); an MCP server at a public HTTPS address for Muse/Dots (C-T3); cost cap and ask-first rule (C-B1, C-B2). |

## What Was Inferred

- **No existing practice to discover.** With no code, CI, linter or deploy
  configuration and only three commits, the repository shows no convention apart from
  committing directly to `master`. Every practice was therefore settled by the team in
  the interview, not discovered from evidence.
- **Branch name.** The repository uses `master`, which differs from the `org.md`
  default `main`.
- **Environments.** A demo is the only "production", so one auto-deployed demo
  environment was suggested instead of the `org.md` staging + production pair.
- **CI.** The remote is on GitHub, so GitHub Actions is the obvious no-setup CI. Its
  free allowance has not been checked against current pricing in this stage.

## Interview Decisions

Source: `practices-discovery-questions.md`, including both Requested Changes Feedback
answers and the Consolidated Summary Confirmation (answered "Looks correct"), which is
authoritative.

| Area | Decision | Source |
|---|---|---|
| Time available | About 15-20 hours until the demo, not 48. Hour-based targets suggested in the interview were rescaled to this. | Requested Changes Feedback 1 ("we haven't 48 hours, we have only about 15-2-"), confirmed in the summary |
| Way of Working | Integrate into `master` through short pull requests, squash-merged once CI passes, no required reviewer. Recorded as `Integration branch: master` and `Changes reach main: by pull request`. | Q1 answered B (direct push), then replaced by Q7 answer C (short pull requests so CI can stop a change before it lands); confirmed in the summary |
| Splitting the work | Other participants each take their own pieces (units) and build them in parallel, each merging through pull requests. Who takes which piece is decided at Units Generation and Delivery Planning. | Requested Changes Feedback 2 ("I need to split work for another participants"), confirmed in the summary |
| Walking Skeleton | Yes. First slice: sign in, profile via our agent, one matching round, approved ticket, in-app invitation; working and deployed at about hour 5-6. | Q2 answered A (originally hour 8-12), rescaled to the shorter time in the summary |
| Testing Posture | TDD: a failing test first, then the code. 80% line coverage on core logic only (matching, profiles, tickets), screens and demo-data scripts not counted, checked in CI before merge. | Q3 answered B; Q4 answered A |
| Deployment | One demo environment, deployed on every merge to `master`, quick check after each deploy; undo by redeploying the last good version; changes stop about 2 hours before the demo. | Q5 answered A (originally freeze at hour 44), rescaled in the summary |
| Code Style | Prettier + ESLint with TypeScript defaults, strict TypeScript, checked in CI before merge. | Q6 answered A |
| Hard constraints | None stated beyond the practices above and the existing cost rule in `project.md`. | Whole interview |

Items in `team-practices.md` marked "Suggestion" (Vitest, fakes for Claude and
Muse/Dots in unit tests, one end-to-end smoke test, secrets handling, tagging the demo
build, crude skeleton steps) are the lead's notes. The team did not affirm them.

## Unresolved Uncertainty

- **Time available.** The person wrote "about 15-2-"; it was read as 15-20 hours and
  confirmed in the summary, but the exact figure is not known. Hour targets (skeleton at
  about hour 5-6, freeze about 2 hours before the demo) depend on it.
- **Upstream constraint C-O1 (48 hours)** in the ideation artifacts is now out of date;
  later stages should use 15-20 hours.
- **Hosting platform** is not chosen, so the exact deploy, quick-check and rollback
  commands are not known until the architecture stages. It must follow the cost rule and
  give the MCP server a public HTTPS address.
- **CI and hosting free-tier limits** (GitHub Actions minutes, hosting quotas) have not
  been checked against current pricing.
- **TDD within 15-20 hours** with an 80% floor on core logic is a tight commitment for
  parallel work; Build and Test may not loosen the floor later, so planning should size
  units with that in mind.
- **Who takes which unit** is open until Units Generation and Delivery Planning.
