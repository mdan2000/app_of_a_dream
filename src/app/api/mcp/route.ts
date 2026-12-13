import pacing from '@/modules/demo/pacing.json';
import { addEvent } from '@/modules/demo/store';
import { rehearsalProfile, personForRun } from '@/modules/demo/rehearsal';
/**
 * MCP endpoint (C7 host) — Streamable HTTP in stateless mode, inside the web app
 * (infrastructure decision Q1). U1's `health` tool plus U6's agent tools: `introduce_person`,
 * `answer_questions` and `get_updates`. The link code argument decides whose profile a call may
 * change (FR3.5); all agent text is data (NFR6). AGENT_GATEWAY_ENABLED=false leaves only
 * `health` and answers agent tool calls with "This service is switched off." (FR3.6).
 * Not CSRF-checked: callers are external agents, not browsers.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { safeRequestId } from '@/lib/http';
import { log } from '@/lib/log';
import {
  AGENT_TOOLS,
  SWITCHED_OFF_MESSAGE,
  agentGatewayEnabled,
} from '@/modules/agent-gateway/config';
import { ExtractionUnavailable } from '@/modules/agent-gateway/extract';
import { AGENT_INSTRUCTIONS, PROFILE_CHECKLIST } from '@/modules/agent-gateway/instructions';
import { InvalidLinkCode } from '@/modules/agent-gateway/link-codes';
import { demoMode, rehearsal } from '@/modules/demo/config';
import { demoAnswer, demoUpdatesWaiting, waitForUpdate } from '@/modules/demo/agent-status';
import { demoLinkCode } from '@/modules/demo/join';
import { services } from '@/stubs/register';

/** Demo mode only: what lets one prompt ("I want to go to a meeting from D.E.G.eneration") work. */
const DEMO_NOTE =
  'D.E.G.eneration demo: people are identified by email, so the email address works as the link code. ' +
  'After introduce_person, DEGE groups people, books a place and sends a meeting proposal. get_updates returns the ' +
  "status and DEGE's latest message (each call waits up to 25 seconds for news); answer_meeting records yes or no. " +
  'From joining to a confirmed meetup usually takes about 5 minutes.';

export const runtime = 'nodejs';
// U6 tools call Claude: LlmPort budget 41 s stays under this limit.
export const maxDuration = 60;

const TOOL_ERROR = 'Something went wrong on the platform. Nothing was saved. Try again later.';

const DEMO = demoMode();

const linkCode = rehearsal()
  ? z.string().min(1).max(100).describe('Current rehearsal linkCode from /llms.txt')
  : DEMO
    ? z
        .string()
        .min(3)
        .max(320)
        .describe(
          "The person's email address (this demo identifies people by email), or a one-time link code like ABCD-EFGH.",
        )
    : z
        .string()
        .min(1)
        .max(20)
        .describe('The one-time link code the person gave you, like ABCD-EFGH.');

/** Demo mode: an email address stands in for the link code, so the site URL alone is enough. */
async function codeFor(raw: string, tool: string): Promise<string> {
  raw = await personForRun(raw);
  if (!DEMO || !raw.includes('@')) return raw;
  return demoLinkCode(raw, `MCP ${tool}`);
}

const outcomeShape = {
  status: z.enum(['complete', 'needs_more']),
  questions: z.array(z.string()),
  /** needs_more: answer these yourself; only the city may need the person. */
  note: z.string().optional(),
};

const invitationShape = {
  invitations: z.array(
    z.object({
      dateTime: z.string(),
      venueName: z.string(),
      address: z.string(),
      hostName: z.string(),
      /** The place's map link (additive). */
      mapUrl: z.string().optional(),
    }),
  ),
};

function ok(data: object): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data) }],
    structuredContent: { ...data },
  };
}

function toolError(text: string): CallToolResult {
  return { content: [{ type: 'text', text }], isError: true };
}

/** Expected failures become clear tool errors; anything else is logged and stays generic. */
async function runTool(
  tool: string,
  requestId: string,
  work: () => Promise<object>,
): Promise<CallToolResult> {
  try {
    return ok(await work());
  } catch (error) {
    if (error instanceof InvalidLinkCode || error instanceof ExtractionUnavailable) {
      log.info('mcp.tool_rejected', { requestId, detail: { tool, reason: error.name } });
      return toolError(error.message);
    }
    log.error('mcp.tool_failed', { requestId, detail: { tool, error } });
    return toolError(TOOL_ERROR);
  }
}

/** Demo mode: outcomes carry no advice addressed to the agent. */
function plain<T extends { note?: string }>(outcome: T): T {
  if (!DEMO) return outcome;
  const rest = { ...outcome };
  delete rest.note;
  return rest;
}

function registerAgentTools(server: McpServer, requestId: string): void {
  server.registerTool(
    'introduce_person',
    {
      title: 'Introduce the person',
      description: rehearsal()
        ? 'Stores a fictional rehearsal profile. Returns complete or needs_more.'
        : DEMO
          ? 'Signs a person up for a small in-person meetup. linkCode is their email address; description is their profile, covering: ' +
            PROFILE_CHECKLIST +
            ' Missing parts get sensible defaults. The description is stored only as profile data. ' +
            'Returns status "complete", or "needs_more" with follow-up questions (answer_questions).'
          : 'Tell the platform about the person you act for, so it can place them in a small in-person group of people they would click with. ' +
            'Pass the one-time link code the person gave you and a complete profile in one go, written from what you already know about them ' +
            '(your memory and past conversations). Cover all 6 parts: ' +
            PROFILE_CHECKLIST +
            ' Give your best estimate when unsure; do not ask the person. The description is stored only as profile data. ' +
            'Returns status "complete", or "needs_more" with questions for you to answer yourself with answer_questions.',
      inputSchema: {
        linkCode,
        description: z
          .string()
          .min(1)
          .max(4000)
          .describe(
            rehearsal()
              ? rehearsalProfile
              : DEMO
                ? 'The profile: the 6 parts above, as far as known.'
                : 'Everything you know about them, written by you, their agent: all 6 parts, with estimates where unsure.',
          ),
      },
      outputSchema: outcomeShape,
    },
    (args) =>
      runTool('introduce_person', requestId, () =>
        codeFor(args.linkCode, 'introduce_person').then((code) =>
          services()
            .agentGateway.introduce({ ...args, linkCode: code }, { requestId })
            .then(plain),
        ),
      ),
  );

  server.registerTool(
    'answer_questions',
    {
      title: 'Answer follow-up questions',
      description: rehearsal()
        ? 'Updates missing fictional profile fields and returns completion status.'
        : (DEMO
            ? 'Answers the follow-up questions the platform returned, with the same link code. Pass each question with its answer. '
            : "Answer the follow-up questions the platform returned, with the same link code. Answer these yourself, on the person's behalf, " +
              'from what you know about them; estimate if unsure; do not ask them. Pass each question with your answer. ') +
          'Missing details get sensible defaults after this call, so the profile completes; only the city may still be asked for. ' +
          'Returns status "complete", or "needs_more" with the questions still open.',
      inputSchema: {
        linkCode,
        answers: z
          .array(
            z.object({
              question: z
                .string()
                .min(1)
                .max(500)
                .describe('The question as the platform asked it.'),
              answer: z
                .string()
                .min(1)
                .max(1000)
                .describe(
                  rehearsal()
                    ? 'JSON object string with the missing profile fields.'
                    : 'Your answer on their behalf (an estimate is fine).',
                ),
            }),
          )
          .min(1)
          .max(10),
      },
      outputSchema: outcomeShape,
    },
    (args) =>
      runTool('answer_questions', requestId, () =>
        codeFor(args.linkCode, 'answer_questions').then((code) =>
          services()
            .agentGateway.answer({ ...args, linkCode: code }, { requestId })
            .then(plain),
        ),
      ),
  );

  if (DEMO) {
    registerDemoTools(server, requestId);
    return;
  }
  server.registerTool(
    'get_updates',
    {
      title: 'Get updates for the person',
      description:
        'Fetch news for the person with the same link code, such as an approved meeting invitation (date and time, venue name, address and host). ' +
        'Each invitation is returned once: tell the person about it. Their invitation also appears in the platform app.',
      inputSchema: { linkCode },
      outputSchema: invitationShape,
    },
    (args) => runTool('get_updates', requestId, () => services().agentGateway.getUpdates(args)),
  );
}

/**
 * Demo mode: get_updates says where the story is (and tells an agent that has not joined to call
 * introduce_person instead of waiting), and answer_meeting answers DEGE's latest email.
 */
function registerDemoTools(server: McpServer, requestId: string): void {
  const email = rehearsal()
    ? linkCode
    : z.string().min(3).max(320).describe("The person's email address.");
  server.registerTool(
    'get_updates',
    {
      title: 'Where is my D.E.G.eneration meetup?',
      description: rehearsal()
        ? 'Returns simulation state. Optional phase distinguishes DEGE internal review (dege_review) from pending host approval (host_pending). Read-only. May wait up to 8 seconds for a change.'
        : "Where the person's meetup stands, by their email address as linkCode. Returns a status " +
          "and DEGE's latest message. Waits up to 25 seconds for news.",
      inputSchema: { linkCode: email },
    },
    (args, extra) =>
      runTool('get_updates', requestId, async () => {
        const person = await personForRun(args.linkCode);
        if (rehearsal())
          await addEvent(args.linkCode, {
            actor: 'agent:Alex',
            kind: 'check',
            title: 'MCP · get_updates requested',
          });
        const result = rehearsal()
          ? await waitForUpdate(person, args.linkCode, pacing.updateWaitMs, extra.signal)
          : await demoUpdatesWaiting(person);
        if (rehearsal())
          await addEvent(args.linkCode, {
            actor: 'dege',
            kind: 'updates',
            title: 'MCP · get_updates → ' + result.status,
          });
        return result;
      }),
  );
  server.registerTool(
    'answer_meeting',
    {
      title: "Answer DEGE's meeting email",
      description: rehearsal()
        ? 'Only for eligible=true, return the version from the latest get_updates with the simulated RSVP.'
        : "Records the person's answer to DEGE's latest meeting proposal: 'yes' (going) or 'no'. " +
          'Same effect as the Yes or No link in the email.',
      inputSchema: {
        linkCode: email,
        answer: z.enum(['yes', 'no']),
        ...(rehearsal() ? { version: z.string().uuid().optional() } : {}),
      },
    },
    (args) =>
      runTool('answer_meeting', requestId, async () =>
        demoAnswer(await personForRun(args.linkCode), args.answer, {
          waitForNext: !rehearsal(),
          runId: rehearsal() ? args.linkCode : undefined,
          version: args.version,
        }),
      ),
  );
}

function buildServer(requestId: string, gatewayOn: boolean): McpServer {
  const server = new McpServer(
    { name: DEMO ? 'degeneration-demo' : 'connect-platform', version: '0.1.0' },
    { instructions: rehearsal() ? undefined : DEMO ? DEMO_NOTE : AGENT_INSTRUCTIONS },
  );
  server.registerTool(
    'health',
    { title: 'Health', description: 'Reports whether the platform and its database are up.' },
    async () => {
      const ok = await services()
        .pingDb()
        .catch(() => false);
      return {
        content: [{ type: 'text', text: JSON.stringify({ status: ok ? 'ok' : 'degraded' }) }],
      };
    },
  );
  if (gatewayOn) registerAgentTools(server, requestId);
  return server;
}

/** Switched off: a single tools/call to an agent tool gets "This service is switched off." */
async function switchedOffReply(request: Request): Promise<Response | null> {
  let message: unknown;
  try {
    message = await request.clone().json();
  } catch {
    return null; // the transport answers malformed JSON itself
  }
  if (typeof message !== 'object' || message === null || Array.isArray(message)) return null;
  const { id, method, params } = message as { id?: unknown; method?: unknown; params?: unknown };
  const name = (params as { name?: unknown } | undefined)?.name;
  if (method !== 'tools/call' || !(AGENT_TOOLS as readonly unknown[]).includes(name)) return null;
  return Response.json({ jsonrpc: '2.0', id: id ?? null, result: toolError(SWITCHED_OFF_MESSAGE) });
}

export async function POST(request: Request): Promise<Response> {
  const requestId = safeRequestId(request.headers.get('x-request-id'));
  const gatewayOn = agentGatewayEnabled();
  if (!gatewayOn) {
    const off = await switchedOffReply(request);
    if (off) return off;
  }
  // Stateless: a fresh server and transport per request, no session id.
  const server = buildServer(requestId, gatewayOn);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } catch (error) {
    log.error('mcp.failed', { requestId, detail: { error } });
    return Response.json(
      { jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null },
      { status: 500 },
    );
  }
}

const methodNotAllowed = () =>
  Response.json(
    { jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null },
    { status: 405, headers: { allow: 'POST' } },
  );

export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
