/**
 * C6 client: POST {appOrigin}/internal/agent-invitations with X-Internal-Token (U6 owns the route).
 * 202 queued, 404 no connected agent, anything else is an error. C6 allows one retry; it is used
 * only for network errors and 5xx, and both attempts fit inside U4's 3 s per-channel wait.
 */
import type { AgentInvitationClient } from './types';

export const AGENT_ATTEMPT_TIMEOUT_MS = 1_400;

export class HttpAgentInvitationClient implements AgentInvitationClient {
  constructor(
    private readonly options: {
      appOrigin: string;
      internalToken: string;
      fetch?: typeof fetch;
      attemptTimeoutMs?: number;
    },
  ) {}

  async queue(input: {
    participantId: string;
    invitationId: string;
    content: Record<string, unknown>;
  }): Promise<'queued' | 'no_connected_agent'> {
    const url = `${this.options.appOrigin.replace(/\/+$/, '')}/internal/agent-invitations`;
    let lastError: unknown;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      let response: Response;
      try {
        response = await (this.options.fetch ?? fetch)(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-internal-token': this.options.internalToken,
          },
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(this.options.attemptTimeoutMs ?? AGENT_ATTEMPT_TIMEOUT_MS),
        });
      } catch (error) {
        lastError = error;
        continue;
      }
      if (response.status === 202) return 'queued';
      if (response.status === 404) return 'no_connected_agent';
      lastError = new Error(`agent_invitations ${response.status}`);
      // 401 and other 4xx will not change on a retry.
      if (response.status < 500) break;
    }
    throw lastError;
  }
}

/** Used when APP_ORIGIN or INTERNAL_TOKEN is missing: agent copies fail, honestly. */
export const unconfiguredAgent: AgentInvitationClient = {
  async queue() {
    throw new Error('agent_not_configured');
  },
};
