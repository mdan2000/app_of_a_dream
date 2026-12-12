# Tech Stack Decisions — u1-walking-skeleton

**Builds on:** `functional-spec.md` and `rules.md` (`construction/u1-walking-skeleton/functional-design/`), the NFRs in `inception/requirements-analysis/requirements.md`, the contracts in `inception/contract-design/contract-summary.md`, and `nfr-requirements-questions.md` (Q1 hosting, Q2/Q3 models). The cost rule in `project.md` is applied: every paid item is stated.

| Area | Choice | Why | Cost |
|---|---|---|---|
| Language | TypeScript (strict) | Team stack; one language for both apps | free |
| Repository | One monorepo: `apps/web` (Next.js), `apps/mcp` (MCP service), `packages/contracts` (`src/contracts/` types), `packages/db` (Prisma schema and client), `packages/llm` (LlmPort) | Both deployables share contracts, schema and LLM adapter | free |
| Web framework | Next.js (App Router) with route handlers for `/api/*` | Screens and API in one deployable; good Vercel fit | free |
| UI | shadcn/ui on Tailwind CSS | Chosen in Refined Mockups | free |
| Database | Postgres on Neon free tier | Shared by both apps; serverless-friendly | 0 USD (free tier) |
| ORM / migrations | Prisma, one migration set owned by U1 | Typed client, simple migrations | free |
| Web hosting | Vercel Hobby, deploy on merge to `master` | Team deployment practice | 0 USD (sleeps/cold starts; warm up before demo) |
| MCP service hosting | Render free web service (Node) | Public HTTPS for Muse/Dots | 0 USD (sleeps after idle; warm up before demo) |
| MCP library | Official MCP TypeScript SDK, streamable HTTP | Muse/Dots connect over MCP | free |
| LLM | Anthropic API: `claude-opus-5-5` for grouping (U3), `claude-sonnet-5-5` for chat (U2) and extraction (U6), behind `LlmPort` | Q3 | Pay-per-use from the organisers' 100-200 USD budget |
| Sessions | Signed HTTP-only cookie (iron-session-style signed cookie) | Functional design Q1 | free |
| Password hashing | bcrypt (cost 10) | Approver passwords seeded hashed | free |
| Tests | Vitest + coverage (v8), Playwright for the end-to-end smoke | Team practice | free |
| CI | GitHub Actions running `npm run verify` on every PR | Team practice; free minutes on public/private repos within limits | 0 USD within free minutes |
| Lint / format | ESLint (TypeScript defaults) + Prettier | Team practice | free |

**Paid items:** only Claude usage, funded by the organisers (about 100-200 USD). Any other paid tier needs the team's go-ahead first.
