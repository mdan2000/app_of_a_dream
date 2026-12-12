# Feasibility & Constraints — Questions

Context: the approved intent statement (`ideation/intent-capture/intent-statement.md`) describes a user-powered platform that forms groups from what people's personal AI agents (Muse, Dots) know about them, built for a hackathon demo. The repository also holds a hackathon data kit (`kit_hackathon_networking/`): 200 simulated survey answers from professionals in Spain about networking, plus their work history, companies and who-knows-whom relationships.

---

## Q1. [Product owner] Time until the demo

How much time is there between now and the final demo / pitch? This decides how much of the product can really be built versus shown.

A. 48 hours or less (a hackathon weekend)
B. 3 to 7 days
C. 2 to 4 weeks
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [Product owner] Who is building it

How many people will build the product, and with what roles?

A. Just you
B. 2-3 people, mostly developers
C. 4 or more, including design and/or business roles
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q3. [Developer] Tech stack and skills

Which stack does the team know best? Choosing what the team already knows is the biggest time saver for a demo.

A. TypeScript end to end (e.g. Node / Next.js / React)
B. Python backend with a web frontend
C. A mobile app (React Native, Flutter, native)
D. No preference: recommend one
X. Other (please specify)

[Answer]: A

## Q4. [Architect] Connecting to Muse, Dots and similar agents

The core flow starts with the person connecting their personal AI agent. Do you know whether Muse, Dots or similar agents offer a way for another agent or app to talk to them?

A. Yes: they have a public API or agent protocol we can use
B. Not sure: this needs research
C. No access for now: simulate the agents' data for the demo
D. Not applicable
X. Other (please specify)

[Answer]: B

## Q5. [Architect] Data for the demo

The hackathon kit has 200 simulated professionals in Spain (survey answers, needs, what they can help with, how they feel about networking) and their relationships. How should the demo use it?

A. Use the kit as the simulated participant pool: each row stands in for a person whose agent shares their data
B. Use the kit only for insights in the pitch; the demo runs with a few real people
C. Don't use the kit
D. Not yet defined
X. Other (please specify)

[Answer]: X. It shoud be mix. Use this data, new one that we will synthetic, some data for record demo and for live demo etc

## Q6. [Compliance] Personal data rules

The platform stores personal information (personality, needs, availability) about people in Spain / the EU. How should personal-data rules (GDPR) be treated in the first version?

A. GDPR applies, but the demo uses only simulated data, so it is noted as a constraint for later
B. GDPR applies and the first version must handle it (consent to share agent data, delete my data)
C. No regulatory concerns for this product
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q7. [Architect] Where it runs, and budget

Where should the demo run, and is there money to spend on hosting?

A. AWS: we have an account and some credits
B. Free hosted platforms (e.g. Vercel, Supabase, Render)
C. Runs only locally on a laptop for the demo
D. Not yet defined
X. Other (please specify)

[Answer]: X. If there up to 20-30 bucks I can use aws. preferable free options. But about each decision you can ask with decription for which needs it, how many cost ans what prize for use paid systems

## Q8. [Architect] AI model for our agent and the matching

The platform's own agent (for people without Muse/Dots) and the group matching likely need a language model. Which can you use?

A. Claude (Anthropic API)
B. Another provider (OpenAI, Gemini, a local model)
C. No language model: rule-based matching and a simple profile form
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q9. [Product owner] Who takes part in the live demo

In Q5 you said the data should be a mix: the kit, new synthetic data, some for a recorded demo and some for a live demo. In the live demo, who actually goes through the flow?

A. Judges / audience members join live by talking to our agent, and get matched with the simulated pool
B. Team members act as live participants; the audience watches
C. Only the simulated pool is matched live on screen; nobody signs up live
D. Not yet defined
X. Other (please specify)

[Answer]: X. mix of 1, 2 and 3, maybe only one of this category. Will see later

## Q10. [Architect] Plan for Muse / Dots given 48 hours

In Q4 you weren't sure whether Muse or Dots can be connected to, and in Q1 the demo is 48 hours away. How should the build treat these agents?

A. Spend a short, time-boxed check (about 1-2 hours) on a real connection; if it doesn't work, fall back to simulated agents
B. Don't try a real connection: simulate their agents behind a "connect your agent" step that could later be wired to the real thing
C. A real connection to at least one of them is a must for the demo
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Q11. [Architect] How the real connection would work

A quick web search (vendor and third-party docs, not confirmed against Meta's or OpenAI's own docs) suggests that neither Muse (Meta) nor Dots (OpenAI) offers an API we can call to read what they know. Both can instead connect outward to tools over MCP: Muse when given an MCP server URL (some integrations needed public HTTPS with OAuth), Dots through a ChatGPT plugin backed by an MCP server, and that route is unverified for Dots. So the realistic "real connection" is the reverse: we publish our own MCP server, the person adds it to their agent, and their agent talks to ours and shares what it knows. Which agent should be the target?

A. Muse first: publish our MCP server and connect a team member's Muse to it
B. Dots first: package our MCP server as a ChatGPT plugin and connect a team member's Dots
C. Both, in parallel
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Q12. [Product owner] If the real connection doesn't work in time

You set a real connection as a must (Q10), but it's unconfirmed that one is possible (Q4), and there are 48 hours (Q1). If it isn't working by a cut-off point, what happens?

A. Fall back to a simulated agent for the demo and present the real connection as the next step
B. Keep going until it works, even if other features are cut
C. Fall back to any agent that can reach our MCP server (e.g. Claude with our server added) as the "personal agent"
D. Not yet defined
X. Other (please specify)

[Answer]: D

## Consolidated Summary Confirmation

- Time and team: 48 hours or less until the demo (Q1); 2-3 people, mostly developers (Q2)
- Stack: TypeScript end to end (Q3); Claude as the language model for our own agent and the matching (Q8)
- Agents: unclear whether Muse/Dots can be connected (Q4), but a real connection is a must (Q10); approach is our own MCP server that the person's agent connects to, trying Muse and Dots in parallel (Q11); what happens if it doesn't work in time is not yet defined (Q12)
- Data: a mix of the hackathon kit, new synthetic data, data for a recorded demo and for a live demo (Q5); who takes part live is a mix of judges/audience, team members and the simulated pool, to be decided later (Q9)
- Personal data: GDPR is a constraint for later; the demo uses simulated data (Q6)
- Hosting and budget: free options preferred; AWS acceptable up to about 20-30 dollars; every paid choice is to be put to you with its purpose, cost and value (Q7)

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
