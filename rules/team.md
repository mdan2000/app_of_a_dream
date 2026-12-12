# Team-Level Rules

> This team's affirmed practices and corrections. Loaded after `org.md` as
> strict-additive guidance.
> Populated by the practices-discovery affirmation gate. Edit at the gate,
> not directly.

## Way of Working

- We work trunk-based on `master`, the branch the repository already uses. We do not
  rename it to `main`.
- Every change reaches `master` through a short-lived branch and a short pull request.
  The pull request is squash-merged as soon as CI passes. No reviewer is required, so the
  author may merge their own pull request once CI is green.
- We do not push directly to `master`: the pull request is the point where CI stops a
  failing change before it lands.
- The work is split so that each participant takes their own pieces (units) and builds
  them in parallel, each merging through their own pull requests. Who takes which piece
  is decided when the work is broken into units and planned (Units Generation and
  Delivery Planning), not here.
- Suggestion: keep each person in their own area of the code to keep merge conflicts
  rare, and tag the demo build instead of creating release branches.

- **Integration branch**: master
- **Changes reach main**: by pull request

## Walking Skeleton

- Yes: we build a thin end-to-end slice first. A walking skeleton is a minimal version
  that runs the whole way through, built first to prove the pieces connect before the
  real features go in.
- The first slice is: a person signs in, our own agent builds their profile, one
  matching round runs, a ticket is approved, and an in-app invitation appears.
- The slice is working and deployed to the demo environment at about hour 5-6, roughly
  the first third of the time we have.
- Suggestion: each step of the slice may be crude (fixed venue list, naive matching,
  plain screens); what matters is that the pieces are joined and deployed. The command
  that proves the skeleton works end to end is agreed with the team before Construction.

## Testing Posture

- **Methodology**: tdd
- **Methodology evidence**: In the interview the team chose writing tests before the
  code (Q3, answer B: "Before: write a failing test, then the code (TDD)") over the
  framework default of testing after, and confirmed it in the summary.
- **Ordering**: For each testable layer, we first write a failing test, then write the
  code that makes it pass, and repeat layer by layer before the pull request merges.
- Coverage: at least 80% line coverage on core logic only (matching, profiles,
  tickets). Screens and demo-data scripts are not counted. Coverage is checked in CI
  before merge, and a pull request below the floor does not merge.
- Tests run in CI on every pull request, and a pull request with failing tests does not
  merge.
- Suggestion: Vitest as the test runner; fakes in place of Claude and Muse/Dots in unit
  tests so they are fast, free and repeatable; one end-to-end smoke test of the demo
  journey against the deployed app.

## Guard Policy

<!-- Affirmed by the team. Mode: strict, relaxed, or off. Strict here holds for every intent, whatever one person asks in chat; relaxed or off here applies to every intent whose policy came from its scope, unless project.md or the person sets another; changing this line changes it. A section under the retired Change Control heading, written by an earlier release, is still read. -->

## Deployment

- We run one environment, the demo environment. It deploys automatically on every merge
  to `master`.
- After each deploy a quick check confirms the app is up and working. A deploy is not
  done until that check passes.
- Undoing a bad deploy means redeploying the last good version.
- Changes stop about 2 hours before the demo; after that only the build we demo is
  deployed.
- The hosting platform is chosen in later stages and follows the project's cost rule in
  `project.md`: free options first, AWS up to about 20-30 USD, and we ask before any
  paid service or tier.
- Suggestion: secrets (the Claude API key, any credentials for Muse/Dots) live in the
  hosting platform's environment settings and in local `.env` files that are never
  committed.

## Code Style

- Prettier for formatting and ESLint with the TypeScript defaults for linting,
  configured once at the repository root.
- TypeScript in strict mode everywhere.
- Formatting, linting and type checks run in CI before merge, and a failure blocks the
  merge.
- Naming is idiomatic TypeScript (camelCase for variables and functions, PascalCase for
  types and components), with no extra naming rules.
## Forbidden

<!-- Team-specific forbidden patterns -->

## Mandated

<!-- Team-specific mandates -->

## Corrections

<!-- Self-learning loop appends here. -->
