# Infrastructure Design — u1-walking-skeleton — Questions

Context: hosting is already chosen (Vercel Hobby, Neon free, Render free; see `nfr-requirements/tech-stack-decisions.md`). The review of the quality design noted that Render's free service sleeps and can take about 50 s to wake, while the target is 15 s. One choice is open.

---

## Q1. [AWS Platform] Where should the MCP service (for Muse/Dots) run?

A. Inside the Vercel web app as a route (`/api/mcp`, Streamable HTTP). One deploy, no sleeping service, free. Each MCP call must finish within the function time limit
B. Keep a separate Render free service (as planned). Sleeps after 15 min idle, about 50 s to wake; needs a warm-up before the demo
C. Render paid Starter (about 7 USD/month) so it never sleeps
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- The MCP service for Muse/Dots runs inside the Vercel web app as the route `/api/mcp`; there is no separate Render service, so one deploy covers everything and nothing sleeps (Q1)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
