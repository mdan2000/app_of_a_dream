# Scalability Requirements — u1-walking-skeleton

**Builds on:** `functional-spec.md` and `rules.md` (`construction/u1-walking-skeleton/functional-design/`), NFR3 in `inception/requirements-analysis/requirements.md`, and contract C1 in `inception/contract-design/contract-summary.md`.

| ID | Requirement | Check |
|---|---|---|
| NFR3.1 | Demo scale: up to 150 participants and up to 30 people signed in at once (judges and team). This fits the Neon and Vercel free tiers. | Load is not tested; the free-tier limits were reviewed |
| NFR3.2 | Database connections use Prisma's pooled serverless connection string, so Vercel functions do not exhaust Neon's connection limit. | Config review in code generation |
| NFR3.3 | No paid scaling: a need beyond the free tiers is raised with the team first, with the cost (project rule). | Team agreement |
