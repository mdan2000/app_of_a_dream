# Delivery Planning — Questions

Context: 7 units (`inception/units-generation/unit-of-work.md`). U1 is the walking skeleton, a minimal version that runs the whole way through, built first. After it, U2-U6 can be built at the same time, and U7 follows U4 and U6. About 15-20 hours, 2-3 people. A **Bolt** is one build pass over a piece of the work that ends in something that runs; here each Bolt is one unit.

---

## Q1. [Delivery lead] Who builds what

A. Three people. Person 1: U1, then U3 (matching). Person 2: U2 (our agent), then U5 (demo data). Person 3: U6 (Muse/Dots), then U7. U4 (meetings) goes to whoever frees up first
B. Two people. Person 1: U1 → U3 → U4. Person 2: U5 → U2 → U6 → U7
C. Don't assign now: every unit stays open and people take the next free one from the board
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [Delivery lead] What comes first after the skeleton

A. Risk first: U6 (Muse/Dots, with its cut-off) and U3 (matching, the hardest logic) start right after U1
B. Value first: U2, U3 and U4 complete the demo journey before U6 and U5
C. Score each Bolt by (value + urgency + risk reduction) ÷ size (a WSJF-style score) and follow the score
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [Delivery lead] Does anyone start before the skeleton is merged

U1 blocks everything else, and its target is about hour 5-6.

A. Yes. While U1 is being built, others start work that only needs the contracts: the U5 kit mapping, a U6 MCP spike, and U3 matching logic with fakes. They merge after U1 lands
B. No. Everyone helps finish U1 first (pairing), then splits
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Three people (Q1):
  - Person 1 builds U1, the walking skeleton, then U3 (matching)
  - Person 2 builds U2 (our agent), then U5 (demo data)
  - Person 3 builds U6 (Muse/Dots), then U7 (notifications)
  - U4 (meetings) goes to whoever frees up first
- Order after the skeleton is risk first: U6 and U3 start right after U1 (Q2)
- Before U1 is merged, others start contract-only work with fakes: the U5 kit mapping, a U6 MCP spike, U3 matching logic. They merge after U1 lands (Q3)
- Each Bolt is one unit (one build pass ending in something that runs)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
