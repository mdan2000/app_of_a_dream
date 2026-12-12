# Meetings: details, changing your mind, and managing meetings — Plan

**Asked for (2026-12-12, after testing the live demo):**

- Participants see more about their meeting and can confirm, or cancel later.
- The approver sees upcoming and current meetings and can manage them.
- The parked rule ([after U4]) also lands here: a person is in at most 3 upcoming meetings, and none of them overlap.

**Answers:**

- S6 details: "why we matched you" and venue extras (map link, price per person, 2 h length, add-to-calendar).
- Participants can change their mind any time before the meeting starts.
- The approver can cancel a meeting, change its venue or time, remove a member, and see attendance.
- A meeting lasts **2 hours**.

**Builds on:** U4 (`src/modules/meetings`, S6, S7 ticket list, C3 events), U3 (`src/modules/matching`) and U7, if present, for notifications.
**Method:** TDD, with fakes for Claude and notifications. The 80% floor stays unchanged.

## Definitions

- **Meeting length:** `MEETING_DURATION_MIN = 120`.
- **Upcoming:** an approved meeting whose start (`slotDateTime`) is in the future.
- **Current:** an approved meeting that started less than 2 h ago.
- **Past:** anything older. Past meetings are hidden from the default view and don't count toward the limit of 3.
- **Overlap:** two meetings `[start, start + 2 h)` that intersect.

## Steps

- [x] **1. S6 details (participant).** The invitation view adds:
  - the group's "why we matched you" reason,
  - the venue's price per person,
  - a Google Maps link built from the address,
  - "2 hours",
  - an **Add to calendar** link (`GET /api/invitations/{id}/calendar.ics`, only for that participant).

  Text in EN and ES. Tests: the service view, the ics route (owner only, 404 otherwise), and the DOM.

- [x] **2. Confirm, then change your mind.** `respond` allows changing the answer until the meeting starts:
  - yes → no: leave, with the same effects as today (`member.released`, and the meeting is cancelled if fewer than 3 remain).
  - no → yes: rejoin only while the meeting is still on and the limits in step 6 allow it.
  - After the start: refused, with "This meeting has already started".

  S6: "I'll be there" and "Can't go" remain. After a yes, S6 shows "You're going" and a **Cancel my place** button with a confirmation dialog. The "cannot be undone" text goes. Tests first, in the shared suites (memory and Postgres).

- [x] **3. Approver: upcoming and current meetings.** `GET /api/meetings?scope=upcoming|current|past` (approver only). S7 gets tabs: **Pending**, **Upcoming**, **Now**, and **Past** (collapsed). Each meeting shows city, date and time, venue, size, the reason, and attendance (confirmed, declined, no answer, with names). Tests: route authorization (403), scoping by time, DOM.
- [x] **4. Approver: cancel a meeting.** `POST /api/meetings/{ticketId}/cancel` (approver only, idempotent):
  - the ticket and the group become `cancelled`,
  - `meeting.cancelled` is published, so U3 re-pools the members,
  - invitations show "cancelled" on S5 and S6,
  - notifications go out where U7 exists.

  A confirmation dialog comes first. Tests first.

- [x] **5. Approver: change venue or time, remove a member.**
  - `POST /api/meetings/{ticketId}/venue` `{venueId}`: the venue must be in the same city and within the budget cap (C4).
  - `POST /api/meetings/{ticketId}/time` `{slot}`: the slot must be one every remaining member shares, set to the next date with the AC4.2.3 rule. Refused if it would break step 6's rules for any member.
  - `POST /api/meetings/{ticketId}/members/{participantId}/remove`: the same effect as that member declining, including the automatic cancel when fewer than 3 remain.

  Members see the updated S6 and get a "Meeting updated" status. Tests first.

- [x] **6. Max 3 upcoming meetings, no overlaps.**
  - U3 rounds stop excluding people who are in a pending or approved group. They include a person while they have fewer than 3 upcoming or pending meetings, and only into a group whose 2-hour time doesn't overlap any of theirs.
  - The same check runs again at approval, at a time change and at a rejoin. Approving a ticket that would break it for some member removes that member first and tells the approver, rather than refusing the whole ticket.
  - This changes FR6.6 ("never in two groups") to the new rule. The requirement text is updated in the PR.

  Tests first: rounds, approval, and the edge cases at exactly 2 h apart.

- [x] **7. Data (additive migration).**
  - `match_group.slot_date_time` stays the source of the time.
  - New: `meeting_ticket.cancelled_at`, `meeting_ticket.cancelled_by` (enum: approver, too_few), `invitation.responded_at`, `invitation.updated_at`.
  - No other columns. Each is asked for by steps 2, 4 and 5.
  - Added while building (see Assumptions): `invitation.removed_at` (step 5: a member the approver
    removed cannot rejoin, and S6 tells them so), the `CancelledBy` enum for `cancelled_by`, the
    in-process events `member.rejoined` and `meeting.rescheduled` (C3, so U3 keeps owning
    `match_group`), the `member.released` reasons `removed` and `conflict`, and the S5 status
    state `updated` ("Meeting updated").
- [x] **8. Checks.** Lint, format, typecheck and build. Unit and DOM tests run locally, integration tests and e2e run in CI. The Playwright journey is extended: accept, then cancel the place; the approver cancels a meeting.

## Assumptions

- "Current" means started within the last 2 hours. No one marks a meeting finished by hand.
- Past meetings don't count toward the limit of 3.
- A member removed by the approver returns to the matching pool, like a decline.
- Changing the time only offers slots the whole group shares, so nobody gets a time they can't make.
- `invitation.updated_at` is the time the meeting's venue or time last changed for that invitation
  (null until then). S5 shows "Meeting updated" while it is later than the person's last answer;
  answering again (or "I'll be there" once more) clears it.
- `invitation.removed_at` marks a member the approver removed. The answer is stored as "no", so
  every count treats them like a decline, but they cannot rejoin.
- A no -> yes rejoin is announced with `member.rejoined` and a time change with
  `meeting.rescheduled`; U3 handles both on `match_group` (it still owns that table).
- A refused answer (started, removed, limit of 3, overlap) comes back as
  `{ outcome: 'refused', reason }` with HTTP 200, like the existing `cancelled` outcome.
- The automatic round trigger and S7's "waiting" count still count people in no live group; the
  round itself now also considers people who have fewer than 3 upcoming or pending meetings.
- The approver can cancel a pending or an approved meeting; cancelled meetings are listed under
  Past.
- Venue and time changes and member removals apply to upcoming meetings only (not once started).

## Deviations

- **FR6.6 (requirement text, for the PR).** `aidlc/` is not edited here. The requirement in
  `inception/requirements-analysis/requirements.md` should read: "A person is in at most 3 upcoming
  or pending meetings at a time, and none of their meetings overlap (each lasts 2 hours, from its
  start). Past meetings do not count." The U3 round test that encoded "never in two groups" now
  checks the new rule with the same scenario.
- **`invitation.responded_at` already existed** (migration `20261212160000_u4_meetings`). Step 7's
  migration (`20261212200000_meetings_manage`) adds only `meeting_ticket.cancelled_at`,
  `meeting_ticket.cancelled_by` (enum `CancelledBy`), `invitation.updated_at` and
  `invitation.removed_at` (see step 7).
- **Build order.** Step 7's schema and migration were written right after step 1, because steps 2,
  4 and 5 store into the new columns. Every step was still built test-first.
- **Only people in no meeting take the miss / +1 path.** A person already in a meeting who is not
  placed in a round is not counted as "missed" and is never a +1 elsewhere: they are not waiting,
  and S5 keeps showing their meeting instead of "Not this round". They can still be placed into a
  new group by a round, within the step 6 limits.
- **Approval that leaves fewer than 3.** When step 6 takes members out at approval and fewer than 3
  would be left, the ticket is cancelled (recorded as `cancelled_by = approver`, since the approval
  caused it) and the approver is told; no invitations go out.
- **Time and venue changes and removals apply to upcoming approved meetings only**; the approver
  can cancel a pending, upcoming or current meeting (not a past one).
- **Notifications (U7).** No U7 module exists in this repository and C5 only has
  `deliverInvitation`, so cancellations and changes are not sent by email or to agents. They show
  in the app: S5 ("cancelled" / "Meeting updated") and S6.
- **Approve response.** `POST /api/meetings/tickets/{id}/approve` adds a `removed` list only when
  step 6 left someone out, so its existing `{ status }` answer is unchanged otherwise; `status` can
  now also be `cancelled`.
- **S7 tabs.** Pending stays the default tab. The Upcoming and Now tabs come from the polled
  `/api/meetings/tickets` list (which now holds pending, upcoming and current meetings, each with a
  `phase`); Past is fetched from `GET /api/meetings?scope=past` when its tab is opened. Two
  existing DOM tests now open the Upcoming tab before checking approved meetings.
- **Step 8 not fully run here.** Integration tests (Postgres) and the extended Playwright journey
  were written but not run (no database in this environment); they run in CI.
