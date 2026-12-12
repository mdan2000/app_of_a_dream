# Scalability Design — u1-walking-skeleton

**Builds on:** `scalability-requirements.md` and `tech-stack-decisions.md` (`construction/u1-walking-skeleton/nfr-requirements/`), `functional-spec.md`, and contract C1 in `inception/contract-design/contract-summary.md`.

| Requirement | Design |
|---|---|
| NFR3.1 demo scale (≤150 people, ≤30 concurrent) | Stateless route handlers (all state in Postgres or the signed cookie), so Vercel scales functions freely. No in-memory state is relied on across requests. |
| NFR3.2 connection limits | Prisma uses Neon's pooled (PgBouncer) URL for runtime and the direct URL only for migrations. |
| NFR3.3 no paid scaling | Free-tier limits are noted in the README; anything beyond them goes to the team with its cost first. |

**Event bus note:** the in-process bus (C3) delivers events inside the request that published them, after the database commit. Each Vercel function instance runs its own handlers, which is correct because handlers act only on database state.
