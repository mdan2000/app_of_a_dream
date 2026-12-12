# Entities — u1-walking-skeleton

**Builds on:** the Identity component in `inception/domain-design/components.md`, contract C1/C2 in `inception/contract-design/contract-summary.md`, the unit in `inception/units-generation/unit-of-work.md`, and requirements FR1, FR2.2 and FR4.2 in `inception/requirements-analysis/requirements.md`. Decisions are in `functional-design-questions.md` (Q1 cookie sessions, Q2 seeded approvers).

```yaml
entities:
  - name: Participant
    description: A person who joins to be matched; holds the learned profile.
    attributes:
      - { name: participantId, type: identifier, required: true, unique: true, default: generated }
      - { name: name, type: text, required: true, min: 1, max: 80, constraints: "trimmed, not blank" }
      - { name: email, type: email, required: true, unique: true, constraints: "stored lower-cased and trimmed; one participant per email" }
      - { name: city, type: enum, required: false, allowed: [Madrid, Barcelona, Valencia, Sevilla, Other] }
      - { name: interestsGoals, type: text, required: false, max: 2000 }
      - { name: helpWith, type: text, required: false, max: 1000 }
      - { name: comfortLevel, type: integer, required: false, min: 1, max: 5 }
      - { name: preferredGroupSize, type: enum, required: false, allowed: [small, medium, large] }
      - { name: freeSlots, type: list of Slot, required: false, constraints: "no duplicates" }
      - { name: budgetMax, type: integer euros, required: false, min: 0, max: 1000 }
      - { name: invitationChannel, type: enum, required: true, allowed: [app, email, agent], default: app }
      - { name: profileSource, type: enum, required: true, allowed: [chat, muse, dots, import], default: chat }
      - { name: profileStatus, type: enum, required: true, allowed: [incomplete, complete], default: incomplete }
      - { name: isSimulated, type: boolean, required: true, default: false }
      - { name: datasetTag, type: text, required: false }
      - { name: createdAt, type: timestamp, required: true, default: now }
    relationships: []
  - name: ApproverAccount
    description: A team member allowed to open the approver screen.
    attributes:
      - { name: email, type: email, required: true, unique: true, constraints: "lower-cased" }
      - { name: displayName, type: text, required: true, max: 80 }
      - { name: passwordHash, type: secret hash, required: true, constraints: "slow salted hash; plain password never stored or logged" }
    relationships: []
  - name: Session
    description: The signed, HTTP-only cookie that remembers who is calling (not stored in the database).
    attributes:
      - { name: subjectId, type: identifier, required: true, constraints: "participantId or approver email" }
      - { name: role, type: enum, required: true, allowed: [participant, approver] }
      - { name: issuedAt, type: timestamp, required: true }
    relationships:
      - { to: Participant, cardinality: "0..1", direction: "session -> participant when role=participant" }
      - { to: ApproverAccount, cardinality: "0..1", direction: "session -> approver when role=approver" }
value_objects:
  - name: Slot
    allowed: [weekday-morning, weekday-afternoon, weekday-evening, weekend-morning, weekend-afternoon, weekend-evening]
```

## Summary

- **Participant** is the person plus their learned profile. Email is the unique key used to resume. A profile is "complete" only when interests/goals, comfort level, preferred group size, at least one free slot, budget and city are all set.
- **ApproverAccount** holds team members who can approve. Rows are seeded with hashed passwords: U1 seeds one for its skeleton check, then the U5 reset takes over.
- **Session** is not a table. It is the signed cookie that tells every request who is calling and in which role.
- All other units' tables (chat, agent links, rounds, groups, tickets, venues, deliveries) are created by U1's schema per contract C1, but their entities are designed by their owning units.
