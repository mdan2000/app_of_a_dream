# NFR Design — u1-walking-skeleton — Questions

Context: the targets are set in `construction/u1-walking-skeleton/nfr-requirements/`. One design choice is open: the review of those requirements noted that approver sign-in has no protection against password guessing.

---

## Q1. [Architect] Protecting approver sign-in from password guessing

A. Simple limit: after 5 wrong passwords for an email within 10 minutes, refuse that email for 10 minutes. Kept in the database, so it works across Vercel's instances
B. No limit for the demo (accept the risk)
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Consolidated Summary Confirmation

- Approver sign-in has no attempt limit for the demo; the risk is accepted and recorded in the security design (Q1)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
