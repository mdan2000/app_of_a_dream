import type { LlmPort } from '@/contracts/llm';
import { FakeLlm } from '@/lib/llm/fake';
import { SESSION_COOKIE } from '@/lib/session';
import { type AppServices, buildServices } from '@/stubs/register';
import { memoryMatchingWorld } from '../u3/fakes/memory-matching-world';
import { MemoryAgentStore } from './fakes/memory-agent-store';
import { NOW } from './factories';

export const ORIGIN = 'http://localhost:3100';

/** App services over the in-memory stores (install them with useServices). */
export function memoryApp(llm: LlmPort = new FakeLlm()): {
  app: AppServices;
  agentStore: MemoryAgentStore;
} {
  const matching = memoryMatchingWorld();
  const agentStore = new MemoryAgentStore();
  const app = buildServices(
    {
      identityRepo: matching.world,
      matchingStore: matching.store,
      venueLookup: matching.venues,
      ticketStore: matching.world,
      agentStore,
      llm,
      pingDb: async () => true,
    },
    () => NOW,
  );
  return { app, agentStore };
}

export function req(
  path: string,
  init: {
    method?: string;
    body?: unknown;
    cookie?: string;
    origin?: string | null;
    headers?: Record<string, string>;
  } = {},
): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...init.headers };
  if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
  if (init.cookie) headers.cookie = init.cookie;
  return new Request(`${ORIGIN}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body:
      init.body === undefined
        ? undefined
        : typeof init.body === 'string'
          ? init.body
          : JSON.stringify(init.body),
  });
}

export function cookieFrom(response: Response): string {
  const match = new RegExp(`${SESSION_COOKIE}=([^;]*)`).exec(
    response.headers.get('set-cookie') ?? '',
  );
  return `${SESSION_COOKIE}=${match?.[1] ?? ''}`;
}

/** One stateless MCP JSON-RPC request, as an external agent sends it (no Origin header). */
export function mcpRequest(id: number, method: string, params: unknown = {}): Request {
  return req('/api/mcp', {
    method: 'POST',
    origin: null,
    headers: { accept: 'application/json, text/event-stream' },
    body: { jsonrpc: '2.0', id, method, params },
  });
}

export const INITIALIZE_PARAMS = {
  protocolVersion: '2025-06-18',
  capabilities: {},
  clientInfo: { name: 'muse-test', version: '1.0.0' },
};
