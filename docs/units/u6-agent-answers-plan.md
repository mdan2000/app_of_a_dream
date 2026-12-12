# U6 fix: the agent answers for the person — Plan

**Problem (seen live with Muse, 2026-12-12):** after `introduce_person`, Muse asked the person our follow-up questions instead of answering them itself. Two things in our wording point it that way: the questions read as if for the person ("How comfortable is the person…?"), and `answer_questions` asks for "the person's answer". The point of connecting Muse is that the person doesn't have to type their profile again.
**Goal:**

- The agent answers from what it already knows about the person.
- Its estimates are accepted.
- The profile completes after at most one follow-up round.
- Only the city may still need the person, when the agent genuinely doesn't know it.

**Method:** TDD, with `FakeLlm`. The 80% floor stays unchanged.

## Steps

- [x] **1. Server instructions.** Set the MCP server's `instructions`, which go out in the `initialize` result, to text addressed to the agent. They must say:
  - you act for the person and already know them,
  - fill in their profile from your memory and past conversations,
  - give your best estimate when unsure,
  - do NOT ask the person,
  - follow-up questions are for you to answer.

  Test: the `initialize` result contains the instructions.

- [x] **2. Tool descriptions and inputs.**
  - `introduce_person` asks for a complete profile in one go, with a checklist of the 6 parts and the allowed values.
  - The `description` field is described as "everything you know about them".
  - `answer_questions`: "answer these yourself, on the person's behalf, from what you know; estimate if unsure; do not ask them". The `answer` field becomes "your answer on their behalf (an estimate is fine)".

  Test: the `tools/list` text says the agent answers and doesn't ask.

- [x] **3. Follow-up wording and result.** Rephrase each follow-up question as "From what you know about them, …?". The `needs_more` result gets a `note` field with the same "answer these yourself; don't ask the person" text, and so does the tool's text content. Unit tests come first.
- [x] **4. Defaults after one round.** This applies when `answer_questions` has been called once, or when the agent's answer is "unknown" or empty. Every field except `city` that is still missing gets a default:
  - `comfortLevel` 3,
  - `preferredGroupSize` medium,
  - `budgetMax` 0,
  - `freeSlots` all 6,
  - `interestsGoals`: "Open to meeting new people", but only when nothing at all is known.

  The profile then completes. If `city` is still missing, the result asks only for the city, with a `note` saying this one may need the person. `introduce_person` never fills defaults on the first call, so the agent always gets one chance to answer. Tests come first, about 6, in the shared gateway suite (memory and Postgres).

- [x] **5. Record what was estimated.** Add `agent_link.defaulted_fields` (text[], default empty), an additive migration. It is filled in step 4.
  - S4's "Connected" message adds "Some details were estimated. You can check them on your profile."
  - S5 marks defaulted fields with an "estimated" badge.
  - The S5 profile view belongs to U2, so this is only an additive badge driven by a new optional `estimatedFields` that the status or profile read returns. If U2's code makes that invasive, S4 only.
  - EN and ES text. DOM tests.
- [x] **6. Docs.** Update `docs/agents.md`: the agent answers by itself, how the estimates and defaults behave, and what to tell Muse.
- [x] **7. Checks.**
  - Run locally: unit and DOM tests, lint, format, typecheck and build.
  - Run a scripted MCP sequence against the route with `FakeLlm`: introduce with a partial description, then answer with "unknown" for 3 fields, then expect `complete` with defaults.

## Assumptions

- `agent_link.defaulted_fields` isn't named in any requirement. It exists so the person can see which details were guessed (FR4.1: they can edit them on S5).
- The defaults never set `city`: without it matching can't place the person, and FR6.2 requires a real city.
