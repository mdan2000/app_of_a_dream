# "My meetings" on S5 and real place links — Plan

**Asked for (2026-12-12):**

- Participants should see their meetings and the accept, decline and cancel buttons on S5. Today S5 shows only one "You're invited! →" link.
- The map link must open the real place, not a Google Maps search.
- The venues become real places, chosen and checked separately, then reviewed by the person.

**Method:** TDD. The 80% floor stays unchanged.

## Steps

- [x] **1. Venue place link (data).**
  - Additive migration: `venue.map_url` (text, nullable).
  - Asked for by "the link must open the place".
  - C4 `Venue` gains an optional `mapUrl`.
- [x] **2. Use the place link everywhere.** `mapUrl(...)` in `src/modules/meetings/calendar.ts` returns the venue's `map_url` when it is set. Otherwise it falls back to today's search URL. The link is used on S6, in the new S5 list, in the `.ics` `URL:` field, and in what `get_updates` gives agents (an additive `mapUrl` field). Tests first.
- [x] **3. "My meetings" on S5.**
  - A participant-only `GET /api/me/meetings` lists the person's upcoming and current invitations, at most 3 by the rules. Each row has:
    - the invitation id,
    - date and time,
    - venue name, address and place link,
    - the price,
    - the reason,
    - the state: invited, going, cancelled or updated.
  - S5 gets a **My meetings** section under the status card, one card per meeting, newest first. Each card has:
    - **I'll be there** / **Can't go** while invited,
    - **Cancel my place** while going, with a confirmation that reuses `ConfirmDialog`,
    - the place link,
    - a **Details** link to S6.
  - The buttons call the existing `POST /api/invitations/{id}/respond`. The card updates in place.
  - When the person has no meetings, it shows "No meetings yet. We'll show them here as soon as a group is approved."
  - The single "You're invited! →" status link stays.
  - EN and ES text, with `data-testid` on every button.
  - Tests first: the service and route (403 or 401 for others, only one's own), and DOM tests for each state.
- [x] **4. Venue loader.** `npm run demo:venues` reads `data/venues.json` (`city`, `name`, `address`, `hostName`, `pricePerPerson`, `mapUrl`) and upserts the venues by (city, name). It doesn't touch people or meetings. It refuses unless `--confirm` is passed. Tests on memory and on a validation schema. The JSON file itself is filled in later, after the person reviews it.
- [x] **5. Checks.** Lint, format, typecheck, build, and the unit and DOM tests. CI runs the integration tests and e2e.

## Assumptions

- `venue.map_url` is nullable. Venues without one keep working with the search link.
- Real venues aren't part of this code PR. They come as `data/venues.json` after the person approves the list.

## Deviations

- **Step 2, unsafe links.** A stored `map_url` that is not an absolute `https://` link is ignored and the search link is used. The `.ics` `URL:` line drops any line break. The C6 content schema accepts an additive `mapUrl` only when it is https.
- **Step 2, how agents get the link.** The link goes into the C5 `deliverInvitation` content when a meeting is approved. U7 will forward that content to C6, and `get_updates` returns what was queued. Invitations queued before this change have no `mapUrl`.
- **Step 3, which meetings are listed.** Meetings the person left ("Can't go" or "Cancel my place") or was removed from are not listed. Over meetings are not listed either. Cancelled meetings that have not started are listed with the state "cancelled", so the person sees that the meeting fell through. "At most 3" comes from the existing limits on approving and on "I'll be there". The list does not cut the result.
- **Step 3, newest first.** "Newest" means the newest invitation first.
- **Step 3, updates.** The list is read when S5 loads and does not poll. A card changes in place after its own buttons are used. A new invitation appears in the list on the next page load. The status link still polls every 3 s.
- **Step 3, more on S5.** The map link label is the existing "Open in Google Maps" text. If the meetings read fails, S5 still renders. The section then says it could not load, and the server logs `meetings.my_meetings_failed`.
- **Step 4, review-only fields.** `data/venues.json` (made by the other task) also carries `source` and `notes` for the person's review. The loader accepts them, checking that `source` is a link, and never stores them. Any other extra field is refused.
- **Step 4, which database and when.** The loader writes to the `DATABASE_URL` database, as `npm run spend` does. It prints only the host. Without `--confirm` it checks the file and refuses before it opens the database. The whole file is written in one transaction. If two stored venues share a city and name, nothing is written.
- **Step 4, no unique index.** Upserting by (city, name) uses a lookup inside the transaction. There is no new unique index on `venue (city, name)`, so there is no new data-model element.
