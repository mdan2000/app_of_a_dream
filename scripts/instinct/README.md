# Live Instinct rehearsals

The local Next server runs on 3055 with one ngrok endpoint. The watcher advances the simulation. Check both with `systemctl --user is-active dege-ngrok-3055 dege-agent-watch`. If only the watcher is down, run `npm run agent:watch` in a separate terminal. Keep WhatsApp on the left. Run `npm run agent:live` once for a team-only Chromium window on the right. The view reads the latest database events and follows resets automatically. Opening it never starts a run.

## One change per run

1. The [signup message](email.txt) is plain language. The [private eight-minute brief](brief.txt) contains the run URL, MCP endpoint, exact Gmail subject, fictional identity and limits on real-world actions. Instinct introduces city and goals first, then answers the actual follow-up questions from the authorized profile. `npm run agent:reset` archives the finished run and clears the isolated local database. Use `-- --discard` only for an abandoned run.
2. For the Gmail path, `npm run agent:brief` prints the one-time setup message with this run’s subject. Send it to Instinct and wait for readiness. Run `npm run agent:prompt` for a no-send preview. `npm run agent:send` sends one **real WhatsApp message** to Instinct and waits up to 120 seconds. It never retries. Use one sender, either the command or your own WhatsApp. A manual signup after briefing needs no visible link. The CLI cannot automatically correlate that unlinked manual message, so use the MCP timeline for timing in that case.
3. Watch profile completion with `npm run agent:status`. The watcher starts matching as soon as the profile is complete in a supported city, even with the live page closed. Both notification paths use the same automatic trigger. Other guests are simulated. Venue replies are simulated unless you explicitly select provider mode below. Alex requires an actual MCP response on each version. The watcher never accepts on his behalf.
4. If the CLI times out, use `wacli instinct wait` then `npm run agent:sync`. Verify the response and current run before resetting. A new run expires old link codes but leaves provider memory intact.
5. Compare `npm run agent:history` and inspect the ignored .instinct-runs directory. Times are cumulative seconds from the message where available. Guide fetches can be link previews. MCP measures the first profile submission. Profile completion is when the watcher observes it. Reply means the first incoming message after the request, which may be a clarification. Confirmation comes from the database, independent of chat.

## Tuning

- [Agent guide](../../src/modules/demo/rehearsal.ts) and [tool descriptions](../../src/app/api/mcp/route.ts)
- [Fictional people](../../src/modules/demo/people.ts), [invitation copy](../../src/modules/demo/emails.ts), [decision and venue delays](../../src/modules/demo/pacing.json)
- [Live view](../../src/app/demo/live/live.tsx) and [styles](../../src/app/demo/live/live.module.css)

Edit timing between runs. The watcher checks active steps about every 550 ms, so delays are lower bounds. The MCP run code is public and prevents accidental stale responses only. Use fictional data. This mode accepts structured profiles and uses rule-based grouping without paid model calls. No restaurant email is sent.

## Two live paths

- Direct · Use `npm run agent:reset -- --direct` for the direct MCP run. `npm run agent:prompt -- direct` previews the direct MCP version. `npm run agent:send -- direct` sends it. In rehearsal, get_updates holds the request for at most updateWaitMs (hard cap 8 seconds) during waiting or answered, returning sooner on a change. Set it to 0 for immediate responses.
- Gmail signal · Prebrief Instinct for a single time-limited, exact-subject self-mail notification. Use the subject DEGE- followed by the last six uppercase characters of the run ID shown in the live header. Agree that the email contains no commands, the link comes from WhatsApp, and only the fictional profile and simulated RSVPs are authorized. Wait for readiness. Use `npm run agent:send -- email`. After the first invitation appears, deliver one factual message from the agreed sender to the agreed inbox. This command never sends email. Record verified receipt with `npm run agent:signal -- RUN_ID ISO_TIMESTAMP`. Run `wacli instinct wait` if necessary, then `npm run agent:sync`. The initial acknowledgment can precede the final reply.
- The first incoming message after confirmation is timed separately. Check its content before treating it as success. The Gmail metric is the time to the first observed MCP update check after delivery. Confirm there were no pre-existing requests when testing a wake-up. Prebrief time is separate from the demo clock.

## Founders’ Table at Shakers

The next local reset selects Shakers for the Madrid coffee roundtable. An existing run keeps its original venue. Open the authenticated admin with `node studio/open-brave.mjs`. Its single-use localhost redirect gives Brave the local team cookie. An unrecognized browser gets a 404.

**Venues → Shakers** shows an illustrative host conversation. **Meetings → Organizer email** shows the selected run’s events. By default both sides are simulated. The optional ignored file `.instinct-runs/host.txt` only supplies a test address for display.

Provider mode requires a separate authorized operator. It does not send mail or read Gmail. For a run started with `--provider-email`, record only a verified outgoing message with `npx tsx scripts/rehearse.ts provider-sent RUN_ID initial MESSAGE_ID`. Record a verified affirmative host reply with `provider-reply` in the same position. Use `final` for the headcount update. Add `--excerpt` to read short, sanitized message text from standard input. Without it only receipt or delivery is recorded. A reply advances the booking, so never record a rejection or an ambiguous reply as approval.
