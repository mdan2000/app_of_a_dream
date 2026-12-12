# Practices Discovery — Questions

Context: this is a new project with no code or CI yet, so each suggestion below comes from the framework defaults (`aidlc/spaces/default/memory/org.md`), adapted to the 48-hour, 2-3 person TypeScript build. The draft is in `team-practices.md`, and what it was based on is in `evidence.md`.

---

## Q1. [Developer] Which branch we merge into, and how changes get there

The repo's main branch is `master`; the framework defaults to `main`.

A. `master`: short-lived branches, squash-merged by pull request once CI passes; no required reviewer
B. `master`: everyone pushes directly
C. Rename to `main`, then work by pull request as in A
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q2. [Developer] Build a thin end-to-end slice first?

A walking skeleton is a minimal version that runs the whole way through, built first to prove the pieces connect before the real features go in.

A. Yes: sign in -> profile via our agent -> one matching round -> approved ticket -> in-app invitation, working and deployed early (about hour 8-12)
B. No: build features one by one
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [Quality engineer] Tests before or after the code?

A. After: build each layer, then write and run its tests (framework default)
B. Before: write a failing test, then the code (TDD)
C. Behaviour scenarios first (Given/When/Then), then code, then unit tests
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q4. [Quality engineer] How much test coverage we commit to

For the mvp plan, the framework default is at least 80% line coverage, checked in CI before merge. The default can't be loosened later in the build.

A. 80% on core logic only (matching, profiles, tickets), with screens and demo-data scripts not counted
B. 80% on all code (the framework default as is)
C. A lower floor (please say which)
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q5. [Release engineer] Where and how often we deploy, and how we undo a bad deploy

A. One demo environment that deploys on every merge, with a quick check after each deploy. Undo means redeploying the last good version; changes stop at about hour 44
B. Deploy by hand when we are ready
C. Separate test and production environments
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q6. [Developer] Code formatting and linting

A. Prettier + ESLint (TypeScript defaults), strict TypeScript, checked in CI before merge
B. Same tools, but only run locally (no CI check)
C. No enforced style
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q7. [Release engineer] Where checks run when everyone pushes directly

In Q1 you chose direct pushes to `master`. In Q5 and Q6 you chose deploying on every merge and CI checks before merge. With direct pushes there is no merge step for CI to stop a change at. Which do you mean?

A. CI runs on every push to `master`; a failed check (tests, coverage, lint) stops the deploy, but not the push
B. As A, plus the same checks run on each laptop before pushing (a pre-push hook)
C. Switch to short pull requests after all, so CI can stop a change before it lands
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Consolidated Summary Confirmation

- Time available: about 15-20 hours until the demo, not 48 (Requested Changes Feedback)
- Way of working: integrate into `master` through short pull requests, squash-merged once CI passes, with no required reviewer (Q1 updated by Q7)
- Splitting the work: the work is split so other participants each take their own pieces and build them in parallel, each merging through pull requests. Who takes which piece is set when the work is broken into units and planned (Requested Changes Feedback 2)
- Walking skeleton: yes. First slice is sign in -> profile via our agent -> one matching round -> approved ticket -> in-app invitation, working and deployed in roughly the first third of the time, about hour 5-6 (Q2, rescaled to the shorter time)
- Testing: tests before code (TDD) (Q3); 80% line coverage on core logic only (matching, profiles, tickets), with screens and demo-data scripts not counted (Q4)
- Deployment: one demo environment that deploys on every merge to `master`, with a quick check after each deploy. Undo means redeploying the last good version; changes stop about 2 hours before the demo (Q5, rescaled to the shorter time)
- Code style: Prettier + ESLint with TypeScript defaults, strict TypeScript, checked in CI before merge (Q6)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct

## Requested Changes Feedback

What should change?

[Answer]: Also need to mention that we haven't 48 hours, we have only about 15-2-

## Requested Changes Feedback

What should change?

[Answer]: and I need to split work for another participants
