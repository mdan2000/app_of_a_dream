# Security Design — u1-walking-skeleton

**Builds on:** `security-requirements.md` and `tech-stack-decisions.md` (`construction/u1-walking-skeleton/nfr-requirements/`), workflows W1, W2 and W7 in `functional-spec.md`, and contracts C1, C2, C6, C8 in `inception/contract-design/contract-summary.md`. Decision Q1 in `nfr-design-questions.md`: no sign-in attempt limit for the demo.

## Authentication and Sessions (NFR4.4)

- **Session cookie:** signed with `SESSION_SECRET` (32+ random bytes from env), with `HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/` and a 12 h max age. The payload is `{subjectId, role, issuedAt}`. A bad signature or age over 12 h means signed out.
- **CSRF:** state-changing routes accept only `POST`/`PATCH` with a JSON body, and check that the `Origin` header equals the app's own origin. Together with `SameSite=Lax`, this blocks cross-site form posts.
- **Approver sign-in (NFR4.3):** bcrypt compare against the seeded hash. Unknown email and wrong password return the same message after the same compare work, so the response does not reveal which approver emails exist. **No attempt limit (Q1): accepted demo risk**; approver passwords must be long and random.

## Authorization (NFR4.5)

- A single `requireApprover(session)` guard is the first line of every approver route handler. A route test checks each approver route returns 403 for no session and for a participant session.
- Participant routes use `getCurrentParticipant(request)`, which reads the cookie and never trusts a participant id sent in the body.

## Input Validation (NFR4.6)

- Every route handler parses its body with a zod schema at the boundary. An invalid body returns 400 `{field, message}`. The sign-in schema trims and lower-cases email, and rejects names that are blank or over 80 characters.

## Secrets (NFR4.1, NFR4.2, NFR4.7)

- `packages/config` reads `SESSION_SECRET`, `DATABASE_URL`, `ANTHROPIC_API_KEY`, `INTERNAL_TOKEN`, `SEED_APPROVER_EMAIL`, `SEED_APPROVER_PASSWORD` at start-up and fails fast, naming any missing variable.
- `.env*` files except `.env.example` are git-ignored. CI runs gitleaks on every PR.
- The internal token check uses a constant-time compare.

## Data Protection (NFR5.1, NFR6.1)

- The logger masks emails (`a***@domain`) and never logs passwords, cookies, tokens or prompts' user content.
- `LlmPort` builds requests as `system` (fixed instructions) plus `messages` (user or agent text as content only), never interpolating that text into the system prompt.
- All traffic is HTTPS (Vercel, Render and Neon defaults); Neon encrypts data at rest.

## Accepted Risks

| Risk | Why accepted |
|---|---|
| No sign-in attempt limit for approvers (Q1) | Demo lifetime of hours; long random passwords |
| Email-only participant sign-in | Requirements decision (demo-light sign-in); simulated data |
