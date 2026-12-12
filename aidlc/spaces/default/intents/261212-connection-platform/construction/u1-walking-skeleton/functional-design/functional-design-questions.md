# Functional Design — u1-walking-skeleton — Questions

Context: U1 builds Identity (participant sign-in and resume, approver sign-in with a password), the shared schema and contracts, the event bus, the screen shells, and crude stubs for the rest of the skeleton journey (`inception/units-generation/unit-of-work.md`, `inception/contract-design/contract-summary.md`). Stories: US1.1, US1.2. Most rules are already set; two choices shape U1's design.

---

## Q1. [Developer] How a signed-in person is remembered between requests

A. A signed, HTTP-only cookie holding the participant or approver id and role. It lasts for the browser session, and signing in again with the same email resumes
B. A token kept in the browser's local storage and sent with each request
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [Developer] How approver accounts and passwords are configured

A. An environment setting listing each approver email with a hashed password. Nothing is committed; passwords are checked against the hash
B. Approver rows seeded into the database by the demo-data reset, with hashed passwords
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Consolidated Summary Confirmation

- Sessions: a signed, HTTP-only cookie holds the participant or approver id and role for the browser session. Signing in again with the same email resumes (Q1)
- Approvers: approver rows with hashed passwords are seeded into the database by the demo-data reset, and passwords are checked against the hash. U1 seeds one approver for its own skeleton check until U5 takes over the seeding (Q2)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
