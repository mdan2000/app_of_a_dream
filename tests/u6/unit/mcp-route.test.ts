/**
 * C7 MCP tools through the real route handler with real JSON-RPC requests (stateless: one
 * request each), including the local smoke sequence initialize -> tools/list -> tools/call.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LlmTimeout, type LlmRequest, type LlmResponse } from '@/contracts/llm';
import { POST as mcp, GET as mcpGet } from '@/app/api/mcp/route';
import { FakeLlm } from '@/lib/llm/fake';
import { setLogSink } from '@/lib/log';
import { FOLLOW_UP_QUESTIONS } from '@/modules/agent-gateway/follow-ups';
import { formatLinkCode } from '@/modules/agent-gateway/link-codes';
import { SWITCHED_OFF_MESSAGE } from '@/modules/agent-gateway/config';
import type { AppServices } from '@/stubs/register';
import { useServices } from '@/stubs/register';
import { uniqueEmail } from '../../u1/factories';
import { extractionReply, fullExtraction } from '../factories';
import { INITIALIZE_PARAMS, mcpRequest, memoryApp } from '../harness';

interface ToolResult {
  content: Array<{ type: string; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

async function rpc<T>(response: Response): Promise<T> {
  expect(response.status).toBe(200);
  const body = (await response.json()) as { result?: T; error?: unknown };
  expect(body.error).toBeUndefined();
  return body.result as T;
}

const callTool = async (id: number, name: string, args: unknown) =>
  rpc<ToolResult>(await mcp(mcpRequest(id, 'tools/call', { name, arguments: args })));

describe('MCP tools (C7, FR3.1-FR3.3)', () => {
  let replies: Array<(request: LlmRequest) => LlmResponse>;
  let app: AppServices;
  let linkCode: string;
  let participantId: string;
  let logs: string[];

  beforeEach(async () => {
    delete process.env.AGENT_GATEWAY_ENABLED;
    logs = [];
    setLogSink((line) => logs.push(line));
    replies = [];
    const llm = new FakeLlm((request) => {
      const next = replies.shift();
      if (!next) throw new Error('unexpected Claude call');
      return next(request);
    });
    ({ app } = memoryApp(llm));
    useServices(app);
    const marta = await app.identity.signInParticipant({ name: 'Marta', email: uniqueEmail() });
    participantId = marta.participantId;
    linkCode = formatLinkCode((await app.agentGateway.createLink(participantId, 'muse')).linkCode);
  });

  afterEach(() => {
    delete process.env.AGENT_GATEWAY_ENABLED;
    setLogSink((line) => console.log(line));
    useServices(null);
  });

  it('smoke: initialize, tools/list and tools/call introduce_person, one request each', async () => {
    const init = await rpc<{ serverInfo: { name: string }; capabilities: { tools?: unknown } }>(
      await mcp(mcpRequest(1, 'initialize', INITIALIZE_PARAMS)),
    );
    expect(init.serverInfo.name).toBe('connect-platform');
    expect(init.capabilities.tools).toBeDefined();

    const list = await rpc<{
      tools: Array<{
        name: string;
        description: string;
        inputSchema: { properties: Record<string, unknown>; required?: string[] };
      }>;
    }>(await mcp(mcpRequest(2, 'tools/list')));
    expect(list.tools.map((t) => t.name).sort()).toEqual([
      'answer_questions',
      'get_updates',
      'health',
      'introduce_person',
    ]);
    const byName = Object.fromEntries(list.tools.map((t) => [t.name, t]));
    expect(byName.introduce_person!.inputSchema.required?.sort()).toEqual([
      'description',
      'linkCode',
    ]);
    expect(byName.answer_questions!.inputSchema.required?.sort()).toEqual(['answers', 'linkCode']);
    expect(byName.get_updates!.inputSchema.required).toEqual(['linkCode']);
    expect(byName.introduce_person!.description).toMatch(/link code/i);

    replies.push(() => extractionReply(fullExtraction()));
    const result = await callTool(3, 'introduce_person', {
      linkCode,
      description: 'Marta lives in Sevilla and loves design.',
    });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ status: 'complete', questions: [] });
    expect(JSON.parse(result.content[0]!.text)).toEqual({ status: 'complete', questions: [] });
    expect(await app.agentGateway.linkStatus(participantId)).toBe('connected');
  });

  it('needs_more, then answer_questions completes the profile', async () => {
    replies.push(() => extractionReply({ interestsGoals: 'Design', city: 'Sevilla' }));
    const first = await callTool(1, 'introduce_person', { linkCode, description: 'Design' });
    expect(first.structuredContent).toMatchObject({ status: 'needs_more' });
    expect(first.structuredContent!.questions).toContain(FOLLOW_UP_QUESTIONS.budgetMax);

    replies.push(() => extractionReply(fullExtraction()));
    const second = await callTool(2, 'answer_questions', {
      linkCode,
      answers: [{ question: FOLLOW_UP_QUESTIONS.budgetMax, answer: '15 euros' }],
    });
    expect(second.structuredContent).toEqual({ status: 'complete', questions: [] });
  });

  it('a wrong code is a tool error saying the code is invalid, and changes nothing', async () => {
    const result = await callTool(1, 'introduce_person', {
      linkCode: 'ZZZZ-ZZZZ',
      description: 'x',
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toBe('This code is invalid or expired.');
    expect((await app.identity.getParticipant(participantId)).profileSource).toBe('chat');
  });

  it('a Claude time-out is a retryable tool error and is logged', async () => {
    replies.push(() => {
      throw new LlmTimeout();
    });
    const result = await callTool(1, 'introduce_person', { linkCode, description: 'x' });
    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toMatch(/Nothing was saved\. Try the same call again/);
    expect(logs.join('\n')).toContain('agent.extraction_failed');
  });

  it('an unexpected failure is a generic tool error and is logged, never silent', async () => {
    replies.push(() => {
      throw new TypeError('bug');
    });
    const result = await callTool(1, 'introduce_person', { linkCode, description: 'x' });
    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toMatch(/Something went wrong/);
    expect(logs.join('\n')).toContain('mcp.tool_failed');
  });

  it('rejects arguments that fail the zod input schema', async () => {
    const result = await callTool(1, 'introduce_person', { linkCode });
    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toMatch(/Input validation error/);
  });

  it('get_updates returns a queued invitation once', async () => {
    replies.push(() => extractionReply(fullExtraction()));
    await callTool(1, 'introduce_person', { linkCode, description: 'x' });
    const invite = {
      dateTime: '2026-12-18T19:30:00.000Z',
      venueName: 'Biblioteca Café',
      address: 'Calle de Atocha 10',
      hostName: 'Lucía',
    };
    await app.agentGateway.queueInvitation({ participantId, invitationId: 'i1', content: invite });
    const first = await callTool(2, 'get_updates', { linkCode });
    expect(first.structuredContent).toEqual({ invitations: [invite] });
    const second = await callTool(3, 'get_updates', { linkCode });
    expect(second.structuredContent).toEqual({ invitations: [] });
  });

  it('switched off: only health is listed and an agent tool answers that it is off', async () => {
    process.env.AGENT_GATEWAY_ENABLED = 'false';
    const list = await rpc<{ tools: Array<{ name: string }> }>(
      await mcp(mcpRequest(1, 'tools/list')),
    );
    expect(list.tools.map((t) => t.name)).toEqual(['health']);
    const result = await callTool(2, 'introduce_person', { linkCode, description: 'x' });
    expect(result).toMatchObject({ isError: true, content: [{ text: SWITCHED_OFF_MESSAGE }] });
    expect(SWITCHED_OFF_MESSAGE).toBe('This service is switched off.');
    const health = await callTool(3, 'health', {});
    expect(JSON.parse(health.content[0]!.text)).toEqual({ status: 'ok' });
  });

  it('GET is not allowed (stateless, POST only)', async () => {
    expect((await mcpGet()).status).toBe(405);
  });
});
