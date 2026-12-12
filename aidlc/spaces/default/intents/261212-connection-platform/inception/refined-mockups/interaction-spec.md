# Interaction Specification

**Builds on:** `mockups.md`, the wireframes and user flows in `ideation/rough-mockups/`, the stories (`inception/user-stories/stories.md`) and the requirements (`inception/requirements-analysis/requirements.md`). It uses the component format from `component-spec-template.md`, trimmed to the components that carry logic.

## Global Patterns

- **Inline validation** on blur, with the message under the field; typed values are never cleared.
- **Live status** via `aria-live="polite"` regions on S3 (typing), S4 (connection) and S5 (status card). Statuses refresh by polling every 3 seconds.
- **No modals.** Every action is inline, so there is no focus-trap work.
- **Double-submit protection:** primary buttons disable while their request is in flight (Approve, Send, Continue, I'll be there, Can't go).
- **Language toggle:** switches all copy at once and keeps the choice in the session.

---

## ChatPanel (S3)

| Field | Value |
|---|---|
| Component | ChatPanel |
| Description | Conversation with our agent that fills the profile |
| Category | input |

| State | Description | Trigger |
|---|---|---|
| default | Message list + input | page load |
| loading | Typing indicator | message sent |
| error | Inline alert, last message kept for resend | timeout > 20 s or model failure |
| empty | First agent greeting always shown | new chat |
| complete | "See what I learned" button | all 5 profile parts filled |

| Requirement | Implementation |
|---|---|
| ARIA role | `log` for the message list; input labelled "Your message" |
| Keyboard | Enter sends; Shift+Enter adds a new line; Tab reaches Send |
| Screen reader | New agent messages announced politely |
| Focus | Focus returns to the input after send |

## ProfileField (S5)

| Field | Value |
|---|---|
| Component | ProfileField |
| Description | One learned profile value with inline edit |
| Category | input / display |

| State | Description | Trigger |
|---|---|---|
| default | Value + Edit button | load |
| editing | Input + Save/Cancel | Edit pressed |
| loading | Save disabled with spinner | Save pressed |
| error | Old value restored, error text | save failed |
| success | "Saved" for 3 s | save succeeded |

Keyboard: Enter saves and Escape cancels. Focus goes back to the Edit button when editing ends.

## ChannelPicker (S5)

A RadioGroup with options In the app (default), Email, and Through my agent (only for Muse/Dots profiles). The choice is saved on change, and "Saved" confirms it. Arrow keys move between options.

## InvitationCard (S6)

Shows the date and time, venue, address and host. "I'll be there" and "Can't go" are both enabled until one is chosen. After a choice, the buttons are replaced by the confirmation text and the choice cannot be undone in the demo. If the meeting is cancelled, the card shows the S5 "cancelled" message instead.

## TicketRow (S7)

| Field | Value |
|---|---|
| Component | TicketRow |
| Description | A pending meeting with venue pick and Approve |
| Category | input |

| State | Description | Trigger |
|---|---|---|
| default | Ticket facts + venue Select + disabled Approve | load |
| ready | Approve enabled | venue chosen |
| loading | Approve spinner | Approve pressed |
| success | Row collapses with "Approved. Invitations sent." | approve succeeded |
| error | Inline error, row stays | approve failed |

The venue Select lists only venues in the ticket's city at or under its budget cap. It is never empty, because every city has a 0 € venue (US4.5).

## CityMatchingRow (S7)

Per city: the waiting count, placed out of eligible, coverage %, and a "Run a round now" button. The button shows "Running..." and is disabled while a round runs for that city. When the round ends, the row and the ticket list refresh.

## ConnectStatus (S4)

The address input is read-only with Copy ("Copied" for 2 s). The one-time code is shown large. The status line polls every 3 seconds, and on "Connected" S5 opens after 1.5 seconds.
