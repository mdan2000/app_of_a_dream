# Refined Mockups — Questions

Context: the screens, states, devices (phone and desktop), languages (EN/ES), look (clean, no brand) and accessibility level (best effort) were already settled in `ideation/rough-mockups/`. The stories added the approver's "Run a round now" control, a coverage report and the invitation-channel setting. To save time, only three open points are asked here.

---

## Q1. [Designer] Component library

Which ready-made UI components should the screens use? This decides how fast screens can be built in the TypeScript stack.

A. shadcn/ui on Tailwind CSS (free, copy-in components, fast with React)
B. Plain Tailwind CSS, no component library
C. MUI (Material UI)
D. No preference: recommend one
X. Other (please specify)

[Answer]: A

## Q2. [Designer] Where the approver's new controls go

The stories add "Run a round now" (per city) and a coverage report for the approver (Ana).

A. On the pending-meetings screen (S7): a city row with "Run a round now" and a coverage line per city above the ticket list
B. A second approver tab, "Matching", with the per-city controls and the full coverage report
C. Run-round control on S7, coverage report on its own tab
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [Designer] How detailed the mockups should be

A. Lean: one refined layout per screen, plus a state table (loading/empty/error/success) and the exact copy in EN and ES
B. Detailed: a separate drawing for every state of every screen
C. Lean, and skip the Spanish copy (developers translate as they go)
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Components: shadcn/ui on Tailwind CSS (Q1)
- Approver controls: all on the pending-meetings screen (S7). A per-city row with "Run a round now" and a coverage line sits above the ticket list (Q2)
- Detail: lean. One refined layout per screen, a state table (loading/empty/error/success), and exact copy in English and Spanish (Q3)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
