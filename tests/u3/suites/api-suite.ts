/**
 * C8 /api/matching/rounds and /api/matching/coverage route handlers, shared by the in-memory unit
 * run and the real-Postgres integration run.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Participant } from '@/contracts/identity';
import type { Venue } from '@/contracts/venues';
import { POST as approverSignIn } from '@/app/api/auth/approver/route';
import { POST as participantSignIn } from '@/app/api/auth/participant/route';
import * as coverageRoute from '@/app/api/matching/coverage/route';
import * as roundsRoute from '@/app/api/matching/rounds/route';
import { SESSION_COOKIE } from '@/lib/session';
import type { CoverageRow } from '@/modules/matching/types';
import { type AppServices, type AppStores, buildServices, useServices } from '@/stubs/register';
import { TEST_APPROVER, hashForTest, uniqueEmail } from '../../u1/factories';
import { FRIDAY, simulatedPerson } from '../factories';

export interface MatchingApiHarness {
  stores(): AppStores | Promise<AppStores>;
  addApprover(email: string, passwordHash: string): Promise<void>;
  addVenue(venue: Omit<Venue, 'venueId'>): Promise<Venue>;
  addParticipant(
    fields: Partial<Participant> & { name: string; email: string },
  ): Promise<Participant>;
}

const ORIGIN = 'http://localhost:3100';

function req(
  path: string,
  init: { method?: string; body?: unknown; cookie?: string; origin?: string | null } = {},
) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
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
  const match = new RegExp(`${SESSION_COOKIE}=([^;]*)`).exec(
    response.headers.get('set-cookie') ?? '',
  );
  return `${SESSION_COOKIE}=${match?.[1] ?? ''}`;
}

export function matchingApiBehaviour(harness: MatchingApiHarness): void {
  let app: AppServices;
  let stores: AppStores;

  beforeEach(async () => {
    stores = await harness.stores();
    app = buildServices(stores, () => FRIDAY);
    useServices(app);
  });

  const approverCookie = async () => {
    await harness.addApprover(TEST_APPROVER.email, await hashForTest(TEST_APPROVER.password));
    return cookieFrom(
      await approverSignIn(req('/api/auth/approver', { method: 'POST', body: TEST_APPROVER })),
    );
  };
  const participantCookie = async () =>
    cookieFrom(
      await participantSignIn(
        req('/api/auth/participant', {
          method: 'POST',
          body: { name: 'Rafael', email: uniqueEmail() },
        }),
      ),
    );
  const madridPeople = async (count: number) => {
    await harness.addVenue({
      city: 'Madrid',
      name: 'Biblioteca Café',
      address: 'Calle de Atocha 10',
      hostName: 'Lucía',
      pricePerPerson: 0,
    });
    for (let i = 0; i < count; i += 1) {
      await harness.addParticipant(simulatedPerson(`S${i}`, uniqueEmail('api')));
    }
  };
  const runRound = (body: unknown, cookie?: string, origin?: string | null) =>
    roundsRoute.POST(req('/api/matching/rounds', { method: 'POST', body, cookie, origin }));

  it('both routes allow the 60 s round budget (AC4.2.6)', () => {
    expect(roundsRoute.maxDuration).toBe(60);
    expect(coverageRoute.maxDuration).toBe(60);
  });

  describe('POST /api/matching/rounds', () => {
    it('403 without an approver session, or with a participant session', async () => {
      expect((await runRound({ city: 'Madrid' })).status).toBe(403);
      expect((await runRound({ city: 'Madrid' }, await participantCookie())).status).toBe(403);
    });

    it('403 for a cross-origin request even with an approver session (CSRF)', async () => {
      const cookie = await approverCookie();
      expect((await runRound({ city: 'Madrid' }, cookie, 'https://evil.example')).status).toBe(403);
    });

    it('400 {field, message} for a bad body', async () => {
      const cookie = await approverCookie();
      for (const body of [{ city: 'Other' }, { city: 'Paris' }, {}, '{oops']) {
        const res = await runRound(body, cookie);
        expect(res.status).toBe(400);
      }
      const res = await runRound({ city: 'Lisboa' }, cookie);
      expect(((await res.json()) as { field: string }).field).toBe('city');
    });

    it('runs a round now, even below the threshold (AC4.1.3), and returns its id', async () => {
      await madridPeople(3);
      const cookie = await approverCookie();
      const res = await runRound({ city: 'Madrid' }, cookie);
      expect(res.status).toBe(200);
      const { roundId } = (await res.json()) as { roundId: string };
      expect(roundId).toEqual(expect.any(String));
      const tickets = await app.tickets.listPending();
      expect(tickets).toHaveLength(1);
      expect(tickets[0]).toMatchObject({ city: 'Madrid', memberCount: 3 });
    });

    it('409 while a round is already running for that city (AC4.1.2)', async () => {
      await madridPeople(3);
      const cookie = await approverCookie();
      await stores.matchingStore.startRound({
        city: 'Madrid',
        trigger: 'auto',
        now: FRIDAY,
        staleBefore: new Date(0),
      });
      const res = await runRound({ city: 'Madrid' }, cookie);
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'round_running' });
    });
  });

  describe('GET /api/matching/coverage', () => {
    it('403 without an approver session', async () => {
      expect((await coverageRoute.GET(req('/api/matching/coverage'))).status).toBe(403);
      const participant = await participantCookie();
      expect(
        (await coverageRoute.GET(req('/api/matching/coverage', { cookie: participant }))).status,
      ).toBe(403);
    });

    it('returns one C8 row per demo city', async () => {
      await madridPeople(4);
      const cookie = await approverCookie();
      await runRound({ city: 'Madrid' }, cookie);
      const res = await coverageRoute.GET(req('/api/matching/coverage', { cookie }));
      expect(res.status).toBe(200);
      const rows = (await res.json()) as CoverageRow[];
      expect(rows.map((r) => r.city)).toEqual(['Madrid', 'Barcelona', 'Valencia', 'Sevilla']);
      expect(rows[0]).toMatchObject({
        city: 'Madrid',
        waiting: 0,
        placed: 4,
        eligible: 4,
        notPlaced: [],
        running: false,
        lastRound: { status: 'finished', trigger: 'manual' },
      });
    });
  });
}
