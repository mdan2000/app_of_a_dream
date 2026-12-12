/**
 * MCP endpoint (C7 host) — Streamable HTTP in stateless mode, inside the web app
 * (infrastructure decision Q1). U1 ships only a `health` tool; U6 adds the C7 tools.
 * Not CSRF-checked: callers are external agents, not browsers.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { log } from '@/lib/log';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
// U6 tools call Claude: LlmPort budget 41 s stays under this limit.
export const maxDuration = 60;

function buildServer(): McpServer {
  const server = new McpServer({ name: 'connect-platform', version: '0.1.0' });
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
  return server;
}

export async function POST(request: Request): Promise<Response> {
  // Stateless: a fresh server and transport per request, no session id.
  const server = buildServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } catch (error) {
    log.error('mcp.failed', { detail: { error } });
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
