# Feasibility Assessment — User-Powered Connection Platform

**Inputs:** approved intent statement (`ideation/intent-capture/intent-statement.md`), the answers in `feasibility-questions.md` (Q1-Q12), and the hackathon data kit in `kit_hackathon_networking/`. No market research was run for this mvp plan.

## Overall Verdict

**Feasible as a hackathon demo, with one high-uncertainty item.** The product described in the intent statement (agent-sourced profiles, group matching that leaves nobody out, meeting tickets approved by a human, hosts, post-meeting feedback) can be shown end to end in 48 hours by 2-3 TypeScript developers using Claude (Q1, Q2, Q3, Q8). That holds only if the build stays narrow. The one item that could sink the demo is the **real connection to Muse / Dots**, which you set as a must (Q10) but which nobody has confirmed is possible (Q4).

## Viability by Capability

| Capability (from the intent statement) | Viability in 48h | Why |
|---|---|---|
| Participant sign-in and profile | High | Standard web work in the team's known stack (Q3) |
| Our own agent for people without Muse/Dots (intent: Target Customer) | High | A Claude-backed conversation that produces a profile (Q8, intent Q11) |
| Real connection to Muse / Dots via our MCP server | **Low-Medium, unconfirmed** | Neither appears to offer an API we can call. Both reportedly connect outward to MCP servers, so we publish one and their agent talks to ours (Q11). For Muse this reportedly needs public HTTPS and sometimes OAuth. For Dots it needs a ChatGPT plugin, and that route is unverified. These are third-party claims, not confirmed with Meta or OpenAI |
| Group matching with full coverage (intent metric: matching coverage) | Medium-High | Rule-based grouping plus Claude for compatibility judgements is achievable. Guaranteeing that nobody is left unmatched needs an explicit fallback rule |
| Meeting ticket approved by a human, venue host assigned | High | A simple admin view (intent stakeholder map) |
| Post-meeting satisfaction capture (intent metric: connection quality) | High | A short form. Learning from it is not part of the first version (see the intent's Initial Scope Signal) |
| Subscription revenue (intent metric) | Pitch only in 48h | Payments add risk with no benefit to the demo. Revenue is argued in the pitch |
| Sponsors | Not built | Pitch only (intent Q10) |

## Demo Data Feasibility

The hackathon kit gives 200 simulated professionals in Spain. Each comes with needs, what they can mentor on, frustrations with networking, AI usage, and a who-knows-whom relationship graph. That is enough to drive simulated agents and to test the matching. You chose a mix of kit data, new synthetic data, and separate sets for the recorded and live demos (Q5, Q9). This is feasible. The risk is that preparing several datasets eats into build time (see the RAID log). The kit itself warns that its figures are simulated and must not be presented as validated statistics.

## Technical Risks (summary)

1. Real Muse/Dots connection is unconfirmed, and no fallback is defined (Q4, Q10, Q12). **Highest risk.**
2. 48h is tight for 2-3 people. Scope must be cut hard (Q1, Q2).
3. An MCP server that an external agent can reach must sit at a public HTTPS address, so local-only hosting is not enough (Q7, Q11).
4. Claude API cost is small but not zero, and it counts against the budget (Q7, Q8).

Full detail is in `raid-log.md`. Constraints are in `constraint-register.md`.

## Cloud and Cost View

- A publicly reachable endpoint is needed for the MCP server (Q11). Free hosted platforms can usually give HTTPS. AWS stays within the ~$20-30 ceiling only if used lightly (Q7).
- Every paid choice (hosting tier, Claude usage, domain) goes to the team with its purpose, cost and value before it is taken (Q7). Prices are checked at that point, not estimated here.

## Compliance View

- The platform would hold personal data (personality, needs, availability) about people in Spain/EU, so GDPR applies to the real product. For the demo it is deferred because only simulated data is used (Q6).
- Watch item: a team member who connects their real Muse/Dots shares **real** personal data with our MCP server. That data should be kept minimal and deleted after the demo (Q6, Q10).

## Assumptions & Open Questions

- [assumption] The third-party reports that Muse and Dots can connect outward to an MCP server are accurate enough to attempt. They are unverified against Meta and OpenAI docs (Q11).
- Open: the fallback if the real connection fails by a cut-off is not yet defined (Q12).
- Open: who takes part in the live demo is decided later (Q9).
