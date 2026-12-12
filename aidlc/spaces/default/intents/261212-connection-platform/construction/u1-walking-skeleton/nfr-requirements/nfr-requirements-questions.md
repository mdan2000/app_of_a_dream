# NFR Requirements — u1-walking-skeleton — Questions

Context: U1 fixes the tech stack and hosting every unit builds on. The targets are already set in `inception/requirements-analysis/requirements.md` (NFR1-NFR10). The functional design is in `construction/u1-walking-skeleton/functional-design/`. The project cost rule applies: free first, AWS up to about 20-30 USD, and every paid choice comes with its purpose and cost.

---

## Q1. [Architect] Stack and hosting (all TypeScript)

A. Next.js web app on Vercel's free Hobby tier, Postgres on Neon's free tier (via Prisma), and the MCP service on Render's free web service. Cost: 0 USD. Trade-off: free services sleep when idle, so the first request after a pause is slow; warm them up before the demo
B. Everything on one small AWS setup (App Runner for both apps plus a small RDS Postgres). Cost: roughly 10-25 USD for the hackathon, within the 20-30 USD cap. Pays for: no sleeping, one provider, more control
C. Next.js and the MCP service on Fly.io with SQLite on a volume. Low or zero cost within free allowances, one database file, but harder to share between two apps
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [Architect] Which Claude models to use

Claude usage is pay-per-use on your Anthropic account (not free). Prices should be checked on Anthropic's pricing page before the demo.

A. A small, cheap model (Haiku) for the chat agent and Muse/Dots extraction, and a mid model (Sonnet) for grouping. Lowest cost while grouping quality stays good
B. Sonnet for everything: simpler, somewhat higher cost
C. The most capable model (Opus) for grouping, Haiku elsewhere: best grouping quality, highest cost
D. Not yet defined
X. Other (please specify)

[Answer]: X. we have some money from orgs: around 100-200 dollars for team

## Q3. [Architect] Models, given the Claude budget

In Q2 you said the organisers give the team about 100-200 USD for Claude. Any of the options fits a hackathon demo within that, so the choice is about quality and speed.

A. Sonnet for everything: good quality, simple, comfortably within budget
B. Opus for grouping (the core promise), Sonnet for the chat agent and extraction: best matching quality
C. Haiku for chat and extraction, Sonnet for grouping: cheapest, leaves most of the budget unused
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Consolidated Summary Confirmation

- Stack and hosting: Next.js web app on Vercel's free Hobby tier, Postgres on Neon's free tier via Prisma, and the MCP service on Render's free web service. Cost 0 USD. Free services sleep when idle, so they are warmed up before the demo (Q1)
- Claude budget: about 100-200 USD from the organisers, separate from the hosting cap (Q2)
- Models: Opus for grouping; Sonnet for the chat agent and Muse/Dots extraction (Q3)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
