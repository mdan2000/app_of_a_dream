/**
 * The C6 client against U6's real route handler (in-memory stores): the request it sends is the
 * one /internal/agent-invitations accepts, and each answer maps to the right result.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as agentInvitations } from '@/app/internal/agent-invitations/route';
import { FakeLlm } from '@/lib/llm/fake';
import { HttpAgentInvitationClient, unconfiguredAgent } from '@/modules/notifications/agent-client';
import { type AppServices, useServices } from '@/stubs/register';
import { uniqueEmail } from '../../u1/factories';
import { extractionReply, fullExtraction } from '../../u6/factories';
import { memoryApp } from '../../u6/harness';

const ORIGIN = 'https://connect.example.app';
const content = {
  dateTime: '2026-12-18T18:30:00.000Z',
  venueName: 'Biblioteca Café',
  address: 'Calle de Atocha 10',
  hostName: 'Lucía',
};

let app: AppServices;
beforeEach(() => {
  delete process.env.AGENT_GATEWAY_ENABLED;
  app = memoryApp(new FakeLlm(() => extractionReply(fullExtraction()))).app;
  useServices(app);
});
afterEach(() => useServices(null));

/** Sends the client's requests to the real route handler. */
const toRoute = vi.fn<typeof fetch>(async (url, init) => {
  expect(url).toBe(`${ORIGIN}/internal/agent-invitations`);
  return agentInvitations(new Request(url as string, init));
});

const client = (fetchImpl: typeof fetch = toRoute, token = process.env.INTERNAL_TOKEN!) =>
  new HttpAgentInvitationClient({
    appOrigin: `${ORIGIN}/`,
    internalToken: token,
    fetch: fetchImpl,
  });

async function person(connected: boolean) {
  const p = await app.identity.signInParticipant({ name: 'Marta', email: uniqueEmail('marta') });
  if (connected) {
    const link = await app.agentGateway.createLink(p.participantId, 'muse');
    await app.agentGateway.introduce({ linkCode: link.linkCode, description: 'Marta, Sevilla' });
    return { participantId: p.participantId, linkCode: link.linkCode };
  }
  return { participantId: p.participantId, linkCode: null };
}

describe('C6 agent invitation client', () => {
  it('queues for a connected agent, which then picks the invitation up', async () => {
    const marta = await person(true);
    const result = await client().queue({
      participantId: marta.participantId,
      invitationId: 'inv-1',
      content,
    });
    expect(result).toBe('queued');
    expect(await app.agentGateway.getUpdates({ linkCode: marta.linkCode! })).toEqual({
      invitations: [content],
    });
  });

  it('reports no_connected_agent (404) without retrying', async () => {
    const marta = await person(false);
    toRoute.mockClear();
    expect(
      await client().queue({ participantId: marta.participantId, invitationId: 'i', content }),
    ).toBe('no_connected_agent');
    expect(toRoute).toHaveBeenCalledOnce();
  });

  it('throws on a wrong token (401) without retrying', async () => {
    const marta = await person(true);
    toRoute.mockClear();
    await expect(
      client(toRoute, 'wrong').queue({
        participantId: marta.participantId,
        invitationId: 'i',
        content,
      }),
    ).rejects.toThrow('agent_invitations 401');
    expect(toRoute).toHaveBeenCalledOnce();
  });

  it('retries once after a network error or a 5xx, then gives up', async () => {
    const flaky = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(new Response(null, { status: 202 }));
    expect(await client(flaky).queue({ participantId: 'p', invitationId: 'i', content })).toBe(
      'queued',
    );
    expect(flaky).toHaveBeenCalledTimes(2);

    const down = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 503 }));
    await expect(
      client(down).queue({ participantId: 'p', invitationId: 'i', content }),
    ).rejects.toThrow('agent_invitations 503');
    expect(down).toHaveBeenCalledTimes(2);
  });

  it("does not retry once the caller's time is up, and caps each attempt by it", async () => {
    const signals: AbortSignal[] = [];
    const slowFail = vi.fn<typeof fetch>(async (_url, init) => {
      signals.push(init!.signal!);
      await new Promise((resolve) => setTimeout(resolve, 60));
      throw new TypeError('fetch failed');
    });
    await expect(
      client(slowFail).queue({ participantId: 'p', invitationId: 'i', content }, { timeoutMs: 50 }),
    ).rejects.toThrow('fetch failed');
    expect(slowFail).toHaveBeenCalledTimes(1);

    // A hanging C6 call is aborted when the caller's time runs out, not after 1.4 s.
    const hang = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise<Response>((_, reject) =>
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason)),
        ),
    );
    const started = Date.now();
    await expect(
      client(hang).queue({ participantId: 'p', invitationId: 'i', content }, { timeoutMs: 100 }),
    ).rejects.toBeDefined();
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(hang).toHaveBeenCalledTimes(1);
  });

  it('the unconfigured client always fails with agent_not_configured', async () => {
    await expect(
      unconfiguredAgent.queue({ participantId: 'p', invitationId: 'i', content }),
    ).rejects.toThrow('agent_not_configured');
  });
});
