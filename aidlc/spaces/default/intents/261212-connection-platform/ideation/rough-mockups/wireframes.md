# Wireframes (low fidelity) — User-Powered Connection Platform

**Builds on:** the intent statement (`ideation/intent-capture/intent-statement.md`), the scope document (`ideation/scope-definition/scope-document.md`) and the intent backlog (`ideation/scope-definition/intent-backlog.md`). Answers Q1-Q10 are from `rough-mockups-questions.md`.

**Global rules:** responsive web that works equally on phone and desktop (Q1). A clean, standard look with no brand (Q6). An EN / ES language switch in the header of every screen (Q8). Accessibility is best effort: keyboard reachable, readable contrast, labelled fields (Q7). Phone widths are drawn; on desktop the same content sits in a centred column of about 640px, except the approver list, which widens to a table.

## Screen Inventory

| ID | Screen | User | Backlog item |
|---|---|---|---|
| S1 | Sign in | Participant, approver | IB-01 |
| S2 | Connect your agent | Participant | IB-03, IB-04 |
| S3 | Chat with our agent | Participant | IB-03 |
| S4 | Connect Muse / Dots | Participant | IB-04 |
| S5 | Waiting: status + what we learned | Participant | IB-03, IB-05 |
| S6 | Invitation | Participant | IB-07a |
| S7 | Pending tickets (approver) | Approver | IB-06 |

---

## S1. Sign in

```
+--------------------------------+
| [Logo text]          EN | ES   |
+--------------------------------+
| Meet people you'll click with. |
| Your agent finds the group.    |
|                                |
| Email                          |
| [____________________________] |
|                                |
| [       Continue        ]      |
|                                |
| (link) I approve meetings      |
+--------------------------------+
```

- States: loading (the button shows a spinner), error ("We couldn't sign you in. Check the email and try again."). No empty state.
- A11y: h1 is the tagline; landmarks are header and main; keyboard entry point is the Email field.

## S2. Connect your agent

```
+--------------------------------+
| [Logo text]          EN | ES   |
+--------------------------------+
| How should we get to know you? |
|                                |
| +----------------------------+ |
| | Connect Muse               | |
| +----------------------------+ |
| | Connect Dots               | |
| +----------------------------+ |
| | Talk to our agent          | |
| +----------------------------+ |
|                                |
| We only use what helps us find |
| your group.                    |
+--------------------------------+
```

- If the Muse/Dots connection is switched off at the hour-24 cut-off (scope document), those two buttons disappear and only "Talk to our agent" remains.
- A11y: h1 is the question; the three options are buttons in a list; keyboard entry point is the first option.

## S3. Chat with our agent (must work; Q2, Q9)

```
+--------------------------------+
| < Back   Our agent    EN | ES  |
+--------------------------------+
| (agent) Hi! What kind of       |
|  people would you like to      |
|  meet right now?               |
|                (you) Others in |
|                 design, in my  |
|                 city...        |
| (agent) How do you feel about  |
|  meeting strangers?            |
|                                |
| Profile: [###-----] 3 of 8     |
+--------------------------------+
| [Type a message...    ] [Send] |
+--------------------------------+
```

- Covers the three profile areas (scope document): interests and goals, communication style, and practical constraints (free time, budget, location).
- "Profile: n of 8" shows progress. When it is complete, a "See what I learned" button goes to S5.
- Later, if time allows: a short form before the chat, and a microphone button for voice (Q9).
- States: agent typing (three dots, announced politely); error ("I lost the connection. Your answers are saved. Try again."); empty (the first agent message is always shown).
- A11y: h1 is "Our agent"; landmarks are header, main (the message log as a live region) and footer (the input); keyboard entry point is the message field.

## S4. Connect Muse / Dots

```
+--------------------------------+
| < Back  Connect Muse  EN | ES  |
+--------------------------------+
| 1. Copy this address:          |
|  [https://.../mcp     ] [Copy] |
| 2. In Muse, add it as a tool.  |
| 3. Ask Muse: "Introduce me to  |
|    <platform name>".           |
|                                |
| Status: ( ) Waiting for your   |
|             agent...           |
|                                |
| [ Talk to our agent instead ]  |
+--------------------------------+
```

- Status changes to "Connected. Your agent shared your profile." and then goes on to S5.
- Error: "Your agent hasn't reached us yet. Check the address, or talk to our agent instead."
- A11y: h1 is "Connect Muse" (or Dots); the steps are an ordered list; the status is a live region; keyboard entry point is the Copy button.

## S5. Waiting: status + what we learned (Q3)

```
+--------------------------------+
| [Logo text]          EN | ES   |
+--------------------------------+
| We're finding your group.      |
| ( ) 37 people in this round    |
|                                |
| What we learned about you      |
| Looking for: designers in      |
|  Sevilla                [Edit] |
| Style: small groups, calm      |
|  places                 [Edit] |
| Free: weekday evenings  [Edit] |
| Budget: up to 15 EUR    [Edit] |
+--------------------------------+
```

- Matching runs automatically, with no button (Q10). The status line updates on its own.
- If the person was not placed this round, the status reads "Not this round. We'll try again in the next one." The person never sees "unmatched" wording (2 retries, then best-fit +1, per the scope document).
- Edit opens the field inline. Saving shows "Saved".
- States: loading (skeleton lines), empty ("Nothing learned yet. Talk to our agent."), error (keeps the last saved values and shows "Couldn't save. Try again.").
- A11y: h1 is the status line, h2 is "What we learned about you"; landmarks are header and main; keyboard entry point is the first Edit button.

## S6. Invitation (Q4: time and place only)

```
+--------------------------------+
| [Logo text]          EN | ES   |
+--------------------------------+
| You're invited!                |
|                                |
| Thu 18 Dec, 19:30              |
| Cafe Example, Calle Mayor 1    |
| Host: Ana                      |
| Group: 6 people (a surprise)   |
|                                |
| [ I'll be there ]  [ Can't go ]|
+--------------------------------+
```

- Delivered by the participant's preferred channel. In-app is a Must; email and through-the-agent are Shoulds (intent backlog). The same content appears in every channel.
- The two answer buttons feed the attendance metric (intent statement).
- States: before the invitation arrives, S5 is shown; after "Can't go": "Thanks for telling us. We'll find you another group."
- A11y: h1 is "You're invited!"; the date and place are a definition list; keyboard entry point is "I'll be there".

## S7. Pending tickets (approver; Q5)

```
+--------------------------------------------------+
| Approver                               EN | ES   |
+--------------------------------------------------+
| Pending meetings (3)                             |
|                                                  |
| Group 12 | 6 people | Thu eve | budget <=15 EUR  |
|  Why: design + calm places                       |
|  Venue: [ Cafe Example (Ana)    v ]  [Approve]   |
|--------------------------------------------------|
| Group 13 | 4 people | Sat am  | budget <=0 EUR   |
|  Why: newcomers, outdoor                         |
|  Venue: [ choose...             v ]  [Approve]   |
+--------------------------------------------------+
```

- Approve is disabled until a venue is chosen. The venue list is the fixed list we prepare (scope document).
- After approval, the row moves out with an "Approved. Invitations sent." confirmation.
- States: empty ("No meetings waiting. Matching runs automatically."), loading (skeleton rows), error ("Couldn't approve. Try again.").
- A11y: h1 is "Pending meetings"; each group is a list item with an h2; the venue select has a label; keyboard entry point is the first venue select.

## Assumptions & Open Questions

- [assumption] The invitation has "I'll be there" / "Can't go" buttons so attendance can be measured (intent success metrics). Nobody asked for them directly.
- [assumption] What triggers an automatic round (for example a minimum number of people) is left to Requirements Analysis (Q10).
