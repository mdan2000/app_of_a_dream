# Functional Specification — u1-walking-skeleton

**Implements:** US1.1 and US1.2 from `inception/user-stories/stories.md`, plus the walking-skeleton slice in `inception/units-generation/unit-of-work.md` and the shared contracts C1, C2, C3, C8 (`/api/me/status`), C9 and C10 in `inception/contract-design/contract-summary.md`. Data shape is in `entities.md`; decision logic is in `rules.md`.

## Workflows

### W1 Participant sign-in (US1.1)
1. S1 shows Name and Email; Continue stays disabled until both are non-blank.
2. On submit, validate (BR1.3). On failure, show the field error and keep the values.
3. Look up by lower-cased email: create a participant (BR1.1) or resume one (BR1.2).
4. Set the signed session cookie (role participant) and route to the step BR1.2 names.

### W2 Approver sign-in (US1.2)
1. S1's "I approve meetings" link shows a Password field and "Sign in as approver".
2. Verify the email and password against ApproverAccount (BR1.5). On failure, show "Not an approver account" with no data.
3. On success, set the cookie (role approver) and open S7.

### W3 Skeleton journey (walking skeleton, crude stubs)
1. **Profile stub:** the S3 shell asks 5 fixed questions, one per profile part (interests/goals, communication style as comfort 1-5 plus preferred group size, free time, budget, and city from the 4 demo cities), matching C8's "of 5" progress. Answers are saved through `updateProfile`; on becoming eligible, BR1.8 publishes `profile.completed`. U2 replaces this stub in place at the same route.
2. **Round stub:** on `profile.completed`, a naive matcher takes the participant plus the first seeded simulated people in the same city who share a slot, up to 5 in total (minimum 3). It publishes `group.formed` with: groupId (new), city, memberIds, sharedSlot (the first shared slot), slotDateTime (next calendar day matching the slot: weekday = next Tuesday, weekend = next Saturday; morning 10:00, afternoon 16:00, evening 19:30), budgetCap (the lowest member budgetMax), reason ("Skeleton match"). U3 replaces this stub.
3. **Ticket stub:** on `group.formed`, a pending ticket is created. S7 lists it with one seeded venue; Approve publishes `meeting.approved` and creates in-app invitations. U4 replaces this stub.
4. **Invitation:** S5's status card, fed by `/api/me/status`, shows "You're invited!" and links to a plain S6 (time, venue, host).

### W4 Status card
`/api/me/status` first checks Identity itself: when the city is Other, it answers `out_of_area` and asks no provider. Otherwise it asks each registered status provider (`StatusProvider.getStatus(participantId) → Status | null`, registered by U3 and U4 at start-up). The highest-precedence non-null answer wins: cancelled > invited > not_this_round > waiting. With no provider answer, it says waiting.

### W6 IdentityPort behaviour
- `listEligible(city)` returns complete profiles in that demo city (BR1.10). Matching removes anyone already pooled or in a live group.
- `getParticipant` throws NotFound for an unknown id; `requireApprover` throws Forbidden (BR1.11).
- `updateProfile` applies BR1.8 and BR1.9 and returns the updated participant.

### W7 Sessions
The signed cookie carries one role at a time. Signing in as an approver replaces a participant session, and the reverse. It expires when the browser closes, or after 12 hours, whichever comes first. A tampered or expired cookie means signed out (route to S1). Participant sign-in is email-only by design (demo-light sign-in, requirements Q5).

### W5 Reset seeding (skeleton only)
A setup command seeds 1 approver (email and password from environment values, password stored hashed), one 0 € venue per demo city with a host name, and 5 simulated participants in Madrid. Each simulated participant has a complete profile: slot weekday-evening, budget 10 €, comfort 3, preferred size medium, short interests text, `isSimulated` true, `datasetTag` skeleton. U5 replaces this with the full dataset reset.

## State Machine — Participant.profileStatus

| Current | Event | Guard | Next | Actions |
|---|---|---|---|---|
| incomplete | profile updated | all required parts set (BR1.8) | complete | publish profile.completed if it just became eligible (demo city) |
| incomplete | profile updated | parts still missing | incomplete | none |
| complete | profile edited | city changed from Other to a demo city | complete | publish profile.completed (just became eligible) |
| complete | profile edited | still complete, eligibility unchanged | complete | change applies from the next round |
| complete | profile edited | a required part removed | incomplete | none (no event) |

## Entity Diagram (derived from entities.md)

```mermaid
erDiagram
  PARTICIPANT ||--o| SESSION : "signed in as"
  APPROVER_ACCOUNT ||--o| SESSION : "signed in as"
  PARTICIPANT {
    string participantId
    string email
    string city
    string profileStatus
  }
  APPROVER_ACCOUNT {
    string email
    string passwordHash
  }
  SESSION {
    string subjectId
    string role
  }
```

<!-- Text fallback: a Session is held by either one Participant or one ApproverAccount. Participant has id, email, city and profile status; ApproverAccount has email and password hash; Session has subject id and role. -->

## Rules Summary (derived from rules.md)

BR1.1-BR1.3 cover sign-in, BR1.4 the language switch, BR1.5-BR1.6 approver access, BR1.7 secrets, BR1.8 the completion event, BR1.9 the channel constraint and source mapping, BR1.10 the eligible-people lookup, and BR1.11 lookup errors.

## Error Handling

- Database unavailable: sign-in shows "Something went wrong. Try again." and keeps the typed values; the error is logged.
- Bad or tampered session cookie: treated as signed out and routed to S1.
- An event handler failing: logged, and the triggering request still succeeds; the next round's reconcile step recovers.
