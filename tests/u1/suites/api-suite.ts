/**
 * Route handlers (C8, security-design) called with Request objects. Shared by the real-Postgres
 * integration run (tests/u1/integration/api.test.ts) and the in-memory unit run.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Participant } from '@/contracts/identity';
import type { Venue } from '@/contracts/venues';
import { POST as approverSignIn } from '@/app/api/auth/approver/route';
import { POST as participantSignIn } from '@/app/api/auth/participant/route';
import { POST as signOut } from '@/app/api/auth/sign-out/route';
import { GET as health } from '@/app/api/health/route';
import { GET as getInvitation } from '@/app/api/invitations/[id]/route';
import { GET as myStatus } from '@/app/api/me/status/route';
import { POST as mcp } from '@/app/api/mcp/route';
import { POST as approveTicket } from '@/app/api/meetings/tickets/[id]/approve/route';
import { GET as listTickets } from '@/app/api/meetings/tickets/route';
import { PATCH as patchProfile } from '@/app/api/stub/profile/route';
import { POST as agentInvitations } from '@/app/internal/agent-invitations/route';
import { SESSION_COOKIE } from '@/lib/session';
import { type AppServices, type AppStores, buildServices, useServices } from '@/stubs/register';
import { TEST_APPROVER, completeProfile, hashForTest, uniqueEmail } from '../factories';

export interface ApiHarness {
  stores(): AppStores | Promise<AppStores>;
  addApprover(email: string, passwordHash: string): Promise<void>;
  addVenue(venue: Omit<Venue, 'venueId'>): Promise<Venue>;
  addParticipant(
    fields: Partial<Participant> & { name: string; email: string },
  ): Promise<Participant>;
}

const ORIGIN = 'http://localhost:3100';
const FRIDAY = new Date('2026-12-11T10:00:00Z');

function req(
  path: string,
  init: {
    method?: string;
    body?: unknown;
    cookie?: string;
    origin?: string | null;
    headers?: Record<string, string>;
  } = {},
) {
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

function cookieFrom(response: Response): string {
  const setCookie = response.headers.get('set-cookie') ?? '';
  const match = new RegExp(`${SESSION_COOKIE}=([^;]*)`).exec(setCookie);
  return `${SESSION_COOKIE}=${match?.[1] ?? ''}`;
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });

export function apiBehaviour(harness: ApiHarness): void {
  let app: AppServices;

  beforeEach(async () => {
    app = buildServices(await harness.stores(), () => FRIDAY);
    useServices(app);
  });

  const signInParticipant = async (email = uniqueEmail()) => {
    const res = await participantSignIn(
      req('/api/auth/participant', { method: 'POST', body: { name: 'Rafael', email } }),
    );
    return {
      res,
      cookie: cookieFrom(res),
      body: (await res.json()) as { participantId: string; next: string },
    };
  };

  const signInApprover = async () => {
    await harness.addApprover(TEST_APPROVER.email, await hashForTest(TEST_APPROVER.password));
    const res = await approverSignIn(
      req('/api/auth/approver', { method: 'POST', body: TEST_APPROVER }),
    );
    return cookieFrom(res);
  };

  /** Participant + the seed's 5 simulated people = threshold 6 -> U3 round -> pending ticket. */
  const journeyToPendingTicket = async () => {
    const venue = await harness.addVenue({
      city: 'Madrid',
      name: 'Café Uno',
      address: 'Calle 1',
      hostName: 'Lola',
      pricePerPerson: 0,
    });
    for (const n of ['S1', 'S2', 'S3', 'S4', 'S5']) {
      await harness.addParticipant({
        name: n,
        email: uniqueEmail('sim'),
        ...completeProfile(),
        profileStatus: 'complete',
        isSimulated: true,
        datasetTag: 'skeleton',
      } as Partial<Participant> & { name: string; email: string });
    }
    const participant = await signInParticipant();
    const patched = await patchProfile(
      req('/api/stub/profile', {
        method: 'PATCH',
        body: completeProfile(),
        cookie: participant.cookie,
      }),
    );
    expect(patched.status).toBe(200);
    return { venue, participant };
  };

  describe('POST /api/auth/participant', () => {
    it('200 with a session cookie and the next route', async () => {
      const { res, body } = await signInParticipant('new@example.com');
      expect(res.status).toBe(200);
      expect(body.next).toBe('/connect');
      const setCookie = res.headers.get('set-cookie')!;
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Lax');
    });

    it('400 {field, message} for a bad body', async () => {
      const bad = await participantSignIn(
        req('/api/auth/participant', { method: 'POST', body: { name: 'Ana', email: 'nope' } }),
      );
      expect(bad.status).toBe(400);
      expect(await bad.json()).toEqual({
        field: 'email',
        message: 'Enter a valid email, like ana@example.com',
      });
      const notJson = await participantSignIn(
        req('/api/auth/participant', { method: 'POST', body: '{oops' }),
      );
      expect(notJson.status).toBe(400);
      const missing = await participantSignIn(
        req('/api/auth/participant', { method: 'POST', body: { email: 'a@b.co' } }),
      );
      expect(((await missing.json()) as { field: string }).field).toBe('name');
    });

    it('403 for a cross-origin or missing Origin (CSRF)', async () => {
      const cross = await participantSignIn(
        req('/api/auth/participant', {
          method: 'POST',
          body: { name: 'A', email: 'a@b.co' },
          origin: 'https://evil.example',
        }),
      );
      expect(cross.status).toBe(403);
      const none = await participantSignIn(
        req('/api/auth/participant', {
          method: 'POST',
          body: { name: 'A', email: 'a@b.co' },
          origin: null,
        }),
      );
      expect(none.status).toBe(403);
    });
  });

  describe('POST /api/auth/approver and sign-out', () => {
    it('200 with an approver cookie; 401 "Not an approver account" otherwise', async () => {
      const cookie = await signInApprover();
      expect(cookie).not.toBe(`${SESSION_COOKIE}=`);
      const wrong = await approverSignIn(
        req('/api/auth/approver', {
          method: 'POST',
          body: { email: TEST_APPROVER.email, password: 'wrong' },
        }),
      );
      expect(wrong.status).toBe(401);
      expect(await wrong.json()).toEqual({ message: 'Not an approver account' });
      expect(wrong.headers.get('set-cookie')).toBeNull();
    });

    it('sign-out clears the cookie', async () => {
      const { cookie } = await signInParticipant();
      const res = await signOut(req('/api/auth/sign-out', { method: 'POST', cookie }));
      expect(res.status).toBe(200);
      expect(res.headers.get('set-cookie')).toContain('Max-Age=0');
    });
  });

  describe('participant routes', () => {
    it('PATCH /api/stub/profile needs a participant session and applies updateProfile', async () => {
      const anon = await patchProfile(
        req('/api/stub/profile', { method: 'PATCH', body: { budgetMax: 5 } }),
      );
      expect(anon.status).toBe(401);
      const { cookie } = await signInParticipant();
      const res = await patchProfile(
        req('/api/stub/profile', { method: 'PATCH', body: { budgetMax: 5 }, cookie }),
      );
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        participant: { budgetMax: 5 },
        progress: { done: 1, of: 5 },
      });
      const bad = await patchProfile(
        req('/api/stub/profile', { method: 'PATCH', body: { comfortLevel: 9 }, cookie }),
      );
      expect(bad.status).toBe(400);
    });

    it('GET /api/me/status needs a participant session', async () => {
      expect((await myStatus(req('/api/me/status'))).status).toBe(401);
      const { cookie } = await signInParticipant();
      const res = await myStatus(req('/api/me/status', { cookie }));
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ state: 'waiting' });
    });

    it('treats a tampered cookie as signed out', async () => {
      const { cookie } = await signInParticipant();
      expect((await myStatus(req('/api/me/status', { cookie: `${cookie}x` }))).status).toBe(401);
    });
  });

  describe('approver routes (BR1.6)', () => {
    it('403 without an approver session, 403 with a participant session, 200 with approver', async () => {
      const { participant } = await journeyToPendingTicket();
      expect((await listTickets(req('/api/meetings/tickets'))).status).toBe(403);
      expect(
        (await listTickets(req('/api/meetings/tickets', { cookie: participant.cookie }))).status,
      ).toBe(403);
      const approver = await signInApprover();
      const list = await listTickets(req('/api/meetings/tickets', { cookie: approver }));
      expect(list.status).toBe(200);
      expect((await list.json()) as unknown[]).toHaveLength(1);
    });

    it('approve: 403 for non-approvers, then approved, then already_approved; invitation for its participant only', async () => {
      const { venue, participant } = await journeyToPendingTicket();
      const approver = await signInApprover();
      const [ticket] = (await (
        await listTickets(req('/api/meetings/tickets', { cookie: approver }))
      ).json()) as Array<{ ticketId: string }>;
      const path = `/api/meetings/tickets/${ticket!.ticketId}/approve`;
      const body = { venueId: venue.venueId };
      expect(
        (await approveTicket(req(path, { method: 'POST', body }), params(ticket!.ticketId))).status,
      ).toBe(403);
      expect(
        (
          await approveTicket(
            req(path, { method: 'POST', body, cookie: participant.cookie }),
            params(ticket!.ticketId),
          )
        ).status,
      ).toBe(403);
      const ok = await approveTicket(
        req(path, { method: 'POST', body, cookie: approver }),
        params(ticket!.ticketId),
      );
      expect(await ok.json()).toEqual({ status: 'approved' });
      const again = await approveTicket(
        req(path, { method: 'POST', body, cookie: approver }),
        params(ticket!.ticketId),
      );
      expect(await again.json()).toEqual({ status: 'already_approved' });

      const status = (await (
        await myStatus(req('/api/me/status', { cookie: participant.cookie }))
      ).json()) as { state: string; invitationId: string };
      expect(status.state).toBe('invited');
      const mine = await getInvitation(
        req(`/api/invitations/${status.invitationId}`, { cookie: participant.cookie }),
        params(status.invitationId),
      );
      expect(mine.status).toBe(200);
      expect(await mine.json()).toMatchObject({
        venueName: 'Café Uno',
        hostName: 'Lola',
        address: 'Calle 1',
      });
      const other = await signInParticipant();
      expect(
        (await getInvitation(req('/x', { cookie: other.cookie }), params(status.invitationId)))
          .status,
      ).toBe(404);
      expect((await getInvitation(req('/x'), params(status.invitationId))).status).toBe(401);
      const resumed = await signInParticipant(
        // the same participant signing in again resumes at S6 (BR1.2 condition 1)
        (await app.identity.getParticipant(participant.body.participantId)).email,
      );
      expect(resumed.body.next).toBe(`/invitation/${status.invitationId}`);
    });
  });

  describe('health, MCP and internal routes', () => {
    it('GET /api/health 200 ok, 503 degraded when the DB check fails', async () => {
      const ok = await health();
      expect(ok.status).toBe(200);
      expect(await ok.json()).toEqual({ status: 'ok' });
      useServices({ ...app, pingDb: async () => false });
      const down = await health();
      expect(down.status).toBe(503);
      expect(await down.json()).toEqual({ status: 'degraded' });
    });

    it('POST /api/mcp answers initialize and the health tool (stateless)', async () => {
      const mcpReq = (body: unknown) =>
        req('/api/mcp', {
          method: 'POST',
          body,
          origin: null,
          headers: { accept: 'application/json, text/event-stream' },
        });
      const init = await mcp(
        mcpReq({
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'test', version: '1.0.0' },
          },
        }),
      );
      expect(init.status).toBe(200);
      const initBody = (await init.json()) as { result: { serverInfo: { name: string } } };
      expect(initBody.result.serverInfo.name).toBe('connect-platform');

      const call = await mcp(
        mcpReq({
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/call',
          params: { name: 'health', arguments: {} },
        }),
      );
      const callBody = (await call.json()) as { result: { content: Array<{ text: string }> } };
      expect(JSON.parse(callBody.result.content[0]!.text)).toEqual({ status: 'ok' });
    });

    it('POST /internal/agent-invitations: 401 on a bad token, 404 otherwise (U6 fills it)', async () => {
      const body = { participantId: 'p', invitationId: 'i', content: {} };
      const bad = await agentInvitations(
        req('/internal/agent-invitations', {
          method: 'POST',
          body,
          origin: null,
          headers: { 'x-internal-token': 'wrong' },
        }),
      );
      expect(bad.status).toBe(401);
      const good = await agentInvitations(
        req('/internal/agent-invitations', {
          method: 'POST',
          body,
          origin: null,
          headers: { 'x-internal-token': process.env.INTERNAL_TOKEN! },
        }),
      );
      expect(good.status).toBe(404);
    });
  });
}
