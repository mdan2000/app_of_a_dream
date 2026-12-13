# DEGE organizer rehearsal

This is an opt-in local worker. The existing matcher still selects the group and the rehearsal still uses Shakers. A separate process handles host mail, guest messages and confirmation. The default demo tick skips these runs. The worker refuses to advance an ordinary demo or a different run ID.

## Offline verification

Use a disposable Postgres database. Vitest resets the database in TEST_DATABASE_URL. Never point it at a rehearsal.

```sh
node_modules/.bin/vitest run --project unit tests/organizer
node_modules/.bin/vitest run --project integration tests/organizer
```

The two attendance scenarios vary Marta's message only. They exercise Postgres, matching, meeting approval, invitation updates and the MCP answer handler. Tests replace external services. The SDK test intercepts the HTTP request.

## Separate local environment

Use a fresh Postgres database called dege_organizer at 127.0.0.1 on its own port above 5434. Use a separate checkout and Next process on 3167. Keep this environment independent of the regular rehearsal, including URLs, database, test mailboxes, keys, tunnel and chat. Do not run agent:reset or agent:watch for this worker.

Set the following server variables in a private runtime.env outside the checkout. Use fresh random values for SESSION_SECRET, INTERNAL_TOKEN and DEMO_CONTROL_KEY, each at least 32 characters. Leave Brevo unset.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:55467/dege_organizer
DIRECT_URL=postgresql://USER:PASSWORD@127.0.0.1:55467/dege_organizer
APP_ORIGIN=http://localhost:3167
DEMO_MODE=true
LOCAL_REHEARSAL=true
LLM_MODE=fake
DEMO_PERSON_NAME=Alex
DEMO_PERSON_EMAIL=alex@example.test
AGENT_GATEWAY_ENABLED=true
```

Keep LLM_MODE=fake for the matching and profile services. The worker uses its own explicit Claude client. Initialize an empty database once. Initialization does not contact Gmail or Claude.

```sh
node --env-file="$RUNTIME_ENV" node_modules/prisma/build/index.js migrate deploy
NODE_ENV=development node --env-file="$RUNTIME_ENV" --import tsx scripts/organizer.ts init --signal
APP_ORIGIN="$PUBLIC_ORIGIN" node --env-file="$RUNTIME_ENV" node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3167
```

Set RUNTIME_ENV to the absolute path of the private file and PUBLIC_ORIGIN to the authorized HTTPS origin without a path. Keep APP_ORIGIN=http://localhost:3167 for both CLI commands. Override APP_ORIGIN only for Next. Route the public guide and MCP endpoint to that instance. Keep the demo controls private. Verify that /llms.txt?run=RUN_ID advertises the public /api/mcp URL and current run ID. The run ID is public and does not authenticate callers.

Use the printed run ID for a fresh private setup and signup. The rehearsal JSON slot is `weekday-evening`. With `init --signal`, Instinct is asked to watch ORGANIZER_SELF for the exact subject DEGE- followed by the last six uppercase run ID characters. Only after host approval does the worker send the initial eligible proposal to that inbox. A Gmail send receipt alone does not unlock answers. The worker checks the same message and thread, INBOX label, subject and issue time. If delivery cannot be verified it waits without resending. Revisions require a fresh eligible version over MCP. Use plain `init` for direct MCP without a proposal email. Neither mode sends WhatsApp.

## Next run with threaded host mail

Use the updated organizer worker for a fresh run ID. Leave any existing watcher and mailbox history alone. No schema change is needed. Follow the setup above and start the authorized watcher below for the new ID only.

For a fresh run, preview the private setup and signup separately. Supply the verified sending account as ORGANIZER_SELF for the private signal brief only. These commands read the current run and print text locally. Keep the brief private and discard old copies.

```sh
NODE_ENV=development PUBLIC_ORIGIN="$PUBLIC_ORIGIN" ORGANIZER_SELF="$ORGANIZER_SELF" node --env-file="$RUNTIME_ENV" --import tsx scripts/organizer.ts brief "$RUN_ID"
NODE_ENV=development PUBLIC_ORIGIN="$PUBLIC_ORIGIN" node --env-file="$RUNTIME_ENV" --import tsx scripts/organizer.ts prompt "$RUN_ID"
```

Require Instinct to acknowledge the method and actual interval only in private preflight. The private setup governs every WhatsApp turn. A dege_review phase stops checks immediately and leaves the plan unconfirmed. Only host_pending indicates that the final headcount awaits host confirmation. Each new signup kickoff starts one 30-minute window. Setup and duplicate messages do not start or extend monitoring. Check immediately after signup and at most 20 seconds apart, start to start, while pending even without notifications. Verify the exact From address, inbox and run subject. Stop inbox checks on receipt. Fetch fresh MCP state, wait for verified delivery and compare the initial facts before answering. Use MCP for revisions and final confirmation within the same limit. Direct mode uses MCP only. Stop all checks on completion, cancellation or expiry and leave no scheduled tasks.

If Gmail scheduling is too slow, use the [bounded in-turn fallback](../scripts/instinct/README.md#when-the-gmail-scheduler-is-too-slow) only if Instinct can sustain the interval including tool latency. A rehearsal get_updates call waits for DEGE state, not Gmail. It neither replaces the proposal email nor guarantees the next check. If unsupported, Instinct must say so and stop without claiming readiness. Worker logs cannot establish the cadence of Instinct’s Gmail checks.

Both host requests use `Table confirmation for DEGE (XXXXXXXX)` with the last eight run ID characters in uppercase. Reply directly to the initial request. The worker rechecks that approval and replies to it in the same Gmail thread with the updated headcount. Reply directly to the **updated headcount** to confirm it. Another answer to the initial request cannot confirm the update. The Instinct proposal remains a separate message to ORGANIZER_SELF.

If the approval has changed, its message headers are unusable or Gmail returns a different thread, inspect the run and delivery before taking any action. The worker never retries as a standalone email.

## Live test mode

Only run with authorization for real test emails and Claude usage. Supply ORGANIZER_ANTHROPIC_KEY, ORGANIZER_GMAIL_TOKEN (short-lived access token with Gmail read and send access), ORGANIZER_SELF (the token's mailbox) and ORGANIZER_HOST (Germán’s separate, controlled host mailbox) to the worker process (only the private brief preview also needs ORGANIZER_SELF). For CLIProxyAPI set ANTHROPIC_BASE_URL=http://127.0.0.1:8317 in the worker and use the local proxy client key. The private launcher can refresh in memory before startup. The Node worker cannot refresh credentials during a run. Use fictional messages and names. Selected message bodies are logged in the demo database and sent to Claude.

```sh
NODE_ENV=development node --env-file="$RUNTIME_ENV" --import tsx scripts/organizer.ts watch RUN_ID --send-test-mail
```

Claude selects a tool for each event. The server supplies the recipient and renders the request from validated meeting terms. Only Germán should reply directly to each host request, in plain text. The worker never writes a host reply. The worker polls the matching Gmail thread for a reply from the configured host with the correct In-Reply-To header. A pending answer waits for another direct reply. The fictional guests return natural language. The organizer receives no scripted RSVP values. Instinct answers each version separately over MCP.

The worker stops starting new iterations after 35 minutes, allowing five minutes for setup before the 30-minute signup window. Start it close to kickoff. Require over 40 minutes of remaining Gmail token lifetime at launch, refreshing in memory when necessary. Never persist or print tokens. Worker uptime does not prove that Instinct is monitoring. A timeout without a hold can resume using the same run ID. A counteroffer, rejected action, ambiguous guest response or provider error pauses for inspection. Check demo_event and demo_run.data.organizer before starting another test. A sending event without a receipt means delivery is uncertain. Check the sender mailbox before sending anything else. There is no automated counteroffer negotiation or override. Host identity checks are suitable for controlled test accounts only. No real venue reservation or calendar event is created.

## Real Claude with fictional messages

The opt-in evaluator runs outside Vitest. It uses the organizer's Claude adapter and restricts fetch to the local CLIProxyAPI Messages endpoint. It consumes model quota. All host and participant messages are fictional. Gmail, WhatsApp and the Instinct account are never connected.

Use the local rehearsal variables above, with both database URLs pointing to a **new disposable** Postgres database named `organizer_eval` on 127.0.0.1 at a port of 10000 or above. Apply migrations there. Set `ANTHROPIC_BASE_URL=http://127.0.0.1:8317` and supply the local proxy client key via `ORGANIZER_ANTHROPIC_KEY` in the process environment. Keep real provider credentials out of this process.

```sh
NODE_ENV=development node --import tsx scripts/organizer-eval.ts --use-local-proxy --venue --edges --flows
```

- `--venue` tests 12 initial host replies in English and Spanish.
- `--edges` tests six guest replies and six replies to an updated headcount. A host checking availability should leave the request pending. Conditional offers require review.
- `--flows` requires an empty database. It resets the fixture between two runs. Matching uses the existing local rules. Claude receives the messages and chooses actions. The harness answers as Alex through the MCP handler and captures outgoing mail in memory. It skips presentation delays. The only change in the second run is Marta's reply after Sofía declines.

A nonzero exit indicates a mismatch, a failed assertion or an unavailable provider. Inspect CASE and RESULT lines before interpreting scores. A classification test for a retraction exercises the text while a host request is pending. The watcher stops polling that thread after approval.
