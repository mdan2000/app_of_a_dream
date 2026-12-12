/**
 * C8 /api/agent-link and C6 /internal/agent-invitations route handlers, shared by the in-memory
 * unit run and the real-Postgres integration run.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as agentLinkRoute from '@/app/api/agent-link/route';
import { POST as approverSignIn } from '@/app/api/auth/approver/route';
import { POST as participantSignIn } from '@/app/api/auth/participant/route';
import { POST as agentInvitations } from '@/app/internal/agent-invitations/route';
import { FakeLlm } from '@/lib/llm/fake';
import { type AppServices, type AppStores, buildServices, useServices } from '@/stubs/register';
import { TEST_APPROVER, hashForTest, uniqueEmail } from '../../u1/factories';
import { NOW, extractionReply, fullExtraction } from '../factories';
import { cookieFrom, req } from '../harness';

export interface AgentApiHarness {
  stores(): AppStores | Promise<AppStores>;
  addApprover(email: string, passwordHash: string): Promise<void>;
}

const INVITE = {
  dateTime: '2026-12-18T19:30:00.000Z',
  venueName: 'Biblioteca Café',
  address: 'Calle de Atocha 10',
  hostName: 'Lucía',
};

export function agentApiBehaviour(harness: AgentApiHarness): void {
  let app: AppServices;
  /** Scripted Claude extractions, in turn; a full profile once they run out. */
  let extractions: unknown[];

  beforeEach(async () => {
    extractions = [];
    delete process.env.AGENT_GATEWAY_ENABLED;
    const stores = await harness.stores();
    app = buildServices(
      {
        ...stores,
        llm: new FakeLlm(() => extractionReply(extractions.shift() ?? fullExtraction())),
      },
      () => NOW,
    );
    useServices(app);
  });

  afterEach(() => {
    delete process.env.AGENT_GATEWAY_ENABLED;
    useServices(null);
  });

  const signIn = async () => {
    const res = await participantSignIn(
      req('/api/auth/participant', {
        method: 'POST',
        body: { name: 'Marta', email: uniqueEmail('marta') },
      }),
    );
    const body = (await res.json()) as { participantId: string };
    return { cookie: cookieFrom(res), participantId: body.participantId };
  };

  const postLink = (body: unknown, init: { cookie?: string; origin?: string | null } = {}) =>
    agentLinkRoute.POST(req('/api/agent-link', { method: 'POST', body, ...init }));
  const getLink = (cookie?: string) => agentLinkRoute.GET(req('/api/agent-link', { cookie }));

  const internal = (body: unknown, token: string | null = process.env.INTERNAL_TOKEN!) =>
    agentInvitations(
      req('/internal/agent-invitations', {
        method: 'POST',
        body,
        origin: null,
        headers: token === null ? {} : { 'x-internal-token': token },
      }),
    );

  /** Marta with a code her agent has used to share a complete profile. */
  const connectedMarta = async () => {
    const marta = await signIn();
    const res = await postLink({ agentType: 'muse' }, { cookie: marta.cookie });
    const { linkCode } = (await res.json()) as { linkCode: string };
    await app.agentGateway.introduce({ linkCode, description: 'Marta, Sevilla...' });
    return { ...marta, linkCode };
  };

  describe('POST /api/agent-link (C8, AC2.2.1)', () => {
    it("returns a one-time code and the MCP address for the session's participant", async () => {
      const marta = await signIn();
      const other = await signIn();
      const res = await postLink(
        { agentType: 'dots', participantId: other.participantId },
        { cookie: marta.cookie },
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { linkCode: string; mcpUrl: string };
      expect(body.linkCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      expect(body.mcpUrl).toBe('http://localhost:3100/api/mcp');
      expect(await app.agentGateway.linkStatus(marta.participantId)).toBe('waiting');
      // The id comes from the session, never the body.
      const link = await app.agentGateway.introduce({ linkCode: body.linkCode, description: 'x' });
      expect(link.status).toBe('complete');
      expect((await app.identity.getParticipant(marta.participantId)).profileSource).toBe('dots');
      expect((await app.identity.getParticipant(other.participantId)).profileSource).toBe('chat');
    });

    it('401 without a participant session, also for an approver', async () => {
      expect((await postLink({ agentType: 'muse' })).status).toBe(401);
      await harness.addApprover(TEST_APPROVER.email, await hashForTest(TEST_APPROVER.password));
      const approver = cookieFrom(
        await approverSignIn(req('/api/auth/approver', { method: 'POST', body: TEST_APPROVER })),
      );
      expect((await postLink({ agentType: 'muse' }, { cookie: approver })).status).toBe(401);
      expect((await getLink(approver)).status).toBe(401);
    });

    it('403 from another origin (same-origin check)', async () => {
      const marta = await signIn();
      const res = await postLink(
        { agentType: 'muse' },
        { cookie: marta.cookie, origin: 'https://evil.example' },
      );
      expect(res.status).toBe(403);
    });

    it('400 for an agent type other than muse or dots', async () => {
      const marta = await signIn();
      const res = await postLink({ agentType: 'siri' }, { cookie: marta.cookie });
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ field: 'agentType' });
    });

    it('404 when the Muse/Dots option is switched off (FR3.6)', async () => {
      process.env.AGENT_GATEWAY_ENABLED = 'false';
      const marta = await signIn();
      expect((await postLink({ agentType: 'muse' }, { cookie: marta.cookie })).status).toBe(404);
    });
  });

  describe('GET /api/agent-link (FR3.4)', () => {
    it('reads waiting until the agent has shared a complete profile, then connected', async () => {
      const marta = await signIn();
      await postLink({ agentType: 'muse' }, { cookie: marta.cookie });
      const waiting = await getLink(marta.cookie);
      expect(waiting.status).toBe(200);
      expect(await waiting.json()).toEqual({ status: 'waiting' });

      const connected = await connectedMarta();
      expect(await (await getLink(connected.cookie)).json()).toEqual({ status: 'connected' });
      expect((await getLink()).status).toBe(401);
    });

    it('lists the estimated fields once the platform filled defaults for the agent', async () => {
      const marta = await signIn();
      const res = await postLink({ agentType: 'muse' }, { cookie: marta.cookie });
      const { linkCode } = (await res.json()) as { linkCode: string };
      extractions.push({ interestsGoals: 'Design', city: 'Sevilla', comfortLevel: 2 }, {});
      await app.agentGateway.introduce({ linkCode, description: 'Design, Sevilla' });
      await app.agentGateway.answer({ linkCode, answers: [{ question: 'q', answer: 'unknown' }] });

      expect(await (await getLink(marta.cookie)).json()).toEqual({
        status: 'connected',
        estimatedFields: ['preferredGroupSize', 'freeSlots', 'budgetMax'],
      });
    });
  });

  describe('POST /internal/agent-invitations (C6, FR8.3)', () => {
    it('401 for a missing or wrong token', async () => {
      const body = { participantId: 'p', invitationId: 'i', content: INVITE };
      expect((await internal(body, null)).status).toBe(401);
      expect((await internal(body, 'wrong')).status).toBe(401);
    });

    it('404 when the person has no connected agent', async () => {
      const marta = await signIn();
      const res = await internal({
        participantId: marta.participantId,
        invitationId: 'i',
        content: INVITE,
      });
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'no_connected_agent' });
    });

    it('202 queues for the connected agent, which picks it up once', async () => {
      const marta = await connectedMarta();
      const body = { participantId: marta.participantId, invitationId: 'inv-1', content: INVITE };
      expect((await internal(body)).status).toBe(202);
      expect((await internal(body)).status).toBe(202); // C6 retry
      expect(await app.agentGateway.getUpdates({ linkCode: marta.linkCode })).toEqual({
        invitations: [INVITE],
      });
      expect(await app.agentGateway.getUpdates({ linkCode: marta.linkCode })).toEqual({
        invitations: [],
      });
    });

    it('400 for invitation content that is not {dateTime, venueName, address, hostName}', async () => {
      const marta = await connectedMarta();
      const res = await internal({
        participantId: marta.participantId,
        invitationId: 'inv-1',
        content: { venueName: 'x' },
      });
      expect(res.status).toBe(400);
    });

    it('404 when switched off', async () => {
      const marta = await connectedMarta();
      process.env.AGENT_GATEWAY_ENABLED = 'false';
      const res = await internal({
        participantId: marta.participantId,
        invitationId: 'inv-1',
        content: INVITE,
      });
      expect(res.status).toBe(404);
    });
  });
}
