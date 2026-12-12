# Performance Design — u1-walking-skeleton

**Builds on:** `performance-requirements.md` and `tech-stack-decisions.md` (`construction/u1-walking-skeleton/nfr-requirements/`), `functional-spec.md`, and contract C9 in `inception/contract-design/contract-summary.md`.

| Requirement | Design |
|---|---|
| NFR2.1 LLM timeout | `LlmPort.complete` wraps the Anthropic call in an `AbortController` with a 20 s default (overridable per call). On timeout it throws `LlmTimeout`. Route handlers that call it set the Vercel function `maxDuration` to 30 s (Hobby allows this for Node functions; confirm the limit on Vercel's current docs during setup). |
| NFR7.1 page load under 3 s | Screens are server-rendered with minimal client JS; shadcn components are tree-shaken; no web fonts beyond the system stack. |
| NFR10.4 cold start | The Neon pooled connection string avoids connection storms. A demo warm-up script calls `/api/health` on the web app and `/health` on the MCP service 5 minutes before the demo. The MCP service's first request may take up to about 50 s after sleeping, so it is warmed earlier. |
| NFR1.1 matching speed | Not designed here (U3). The skeleton stub handles at most 5 people. |
