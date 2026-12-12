/**
 * Skeleton stubs (W3, W4) behaviour, shared by the real-Postgres integration run
 * (tests/u1/integration/stubs.test.ts) and the in-memory unit run.
 * U3 replaced the round stub: the journey now runs through the real matching round, wired by
 * buildServices exactly as the app does (threshold 6, rule-based grouping with FakeLlm).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventMap } from '@/contracts/events';
import type { Participant } from '@/contracts/identity';
import type { StatusProvider } from '@/contracts/status';
import type { Venue, VenueLookup } from '@/contracts/venues';
import { publish, subscribe } from '@/lib/events';
import { NotFound } from '@/lib/errors';
import { FakeLlm } from '@/lib/llm/fake';
import type { AgentGatewayStore } from '@/modules/agent-gateway/store';
import type { IdentityRepository } from '@/modules/identity/repository';
import type { IdentityService } from '@/modules/identity/service';
import { nextSlotDateTime } from '@/modules/matching/slot-time';
import type { MatchingStore } from '@/modules/matching/store';
import { StatusService } from '@/modules/status/status-service';
import { buildServices } from '@/stubs/register';
import type { MeetingsService } from '@/modules/meetings/service';
import type { MeetingsStore } from '@/modules/meetings/types';
import { completeProfile, uniqueEmail } from '../factories';

export interface StubWorld {
  identityRepo: IdentityRepository;
  matchingStore: MatchingStore;
  venueLookup: VenueLookup;
  ticketStore: MeetingsStore;
  agentStore: AgentGatewayStore;
  addParticipant(
    fields: Partial<Participant> & { name: string; email: string },
  ): Promise<Participant>;
  addVenue(venue: Omit<Venue, 'venueId'>): Promise<Venue>;
  countInvitations(ticketId: string): Promise<number>;
}

const FRIDAY = new Date('2026-12-11T10:00:00Z');
/** The seed's 5 simulated Madrid people; with the participant that makes the threshold of 6. */
const SEEDED = ['S1', 'S2', 'S3', 'S4', 'S5'];

export function stubsBehaviour(makeWorld: () => StubWorld | Promise<StubWorld>): void {
  let world: StubWorld;
  let identity: IdentityService;
  let formed: Array<EventMap['group.formed']>;
  let approved: Array<EventMap['meeting.approved']>;
  let ticketStub: MeetingsService;

  const simulated = (name: string, overrides: Partial<Participant> = {}) =>
    world.addParticipant({
      name,
      email: uniqueEmail('sim'),
      city: 'Madrid',
      interestsGoals: 'Simulated person',
      comfortLevel: 3,
      preferredGroupSize: 'medium',
      freeSlots: ['weekday-evening'],
      budgetMax: 10,
      profileStatus: 'complete',
      isSimulated: true,
      datasetTag: 'skeleton',
      ...overrides,
    });

  /** The seed's 0 EUR venue in Madrid (every demo city has one). */
  const seedVenue = () =>
    world.addVenue({
      city: 'Madrid',
      name: 'Biblioteca Café',
      address: 'Calle de Atocha 10',
      hostName: 'Lucía',
      pricePerPerson: 0,
    });

  beforeEach(async () => {
    world = await makeWorld();
    const app = buildServices(
      {
        identityRepo: world.identityRepo,
        matchingStore: world.matchingStore,
        venueLookup: world.venueLookup,
        ticketStore: world.ticketStore,
        agentStore: world.agentStore,
        llm: new FakeLlm(),
        pingDb: async () => true,
      },
      () => FRIDAY,
    );
    identity = app.identity;
    ticketStub = app.tickets;
    formed = [];
    approved = [];
    subscribe('group.formed', (p) => {
      formed.push(p);
    });
    subscribe('meeting.approved', (p) => {
      approved.push(p);
    });
  });

  const signUpComplete = async (overrides = {}) => {
    const p = await identity.signInParticipant({ name: 'Rafael', email: uniqueEmail() });
    return identity.updateProfile({
      participantId: p.participantId,
      patch: completeProfile({ budgetMax: 15, ...overrides }),
      source: 'chat',
    });
  };

  describe('automatic round (U3, replaced the round stub)', () => {
    it('groups the participant with same-city people sharing a slot once 6 are waiting', async () => {
      await seedVenue();
      for (const n of SEEDED) await simulated(n);
      await simulated('Elsewhere', { city: 'Sevilla' });
      const me = await signUpComplete();
      expect(formed).toHaveLength(1);
      const group = formed[0]!;
      expect(group.memberIds).toContain(me.participantId);
      expect(group.memberIds).toHaveLength(6);
      expect(group).toMatchObject({
        city: 'Madrid',
        sharedSlot: 'weekday-evening',
        budgetCap: 10,
        slotDateTime: '2026-12-15T18:30:00.000Z',
      });
      expect(group.reason.trim()).not.toBe('');
    });

    it('forms no group below the threshold', async () => {
      await seedVenue();
      await simulated('S1');
      await simulated('S2', { freeSlots: ['weekend-morning'] });
      await signUpComplete();
      expect(formed).toHaveLength(0);
    });

    it('ignores a participant already in a group (idempotent)', async () => {
      await seedVenue();
      for (const n of SEEDED) await simulated(n);
      const me = await signUpComplete();
      expect(formed).toHaveLength(1);
      await publish('profile.completed', { participantId: me.participantId, city: 'Madrid' });
      expect(formed).toHaveLength(1);
    });
  });

  describe('slotDateTime rule', () => {
    it('weekday -> next Tuesday, weekend -> next Saturday at 10:00/16:00/19:30 Madrid time', () => {
      expect(nextSlotDateTime('weekday-evening', FRIDAY)).toBe('2026-12-15T18:30:00.000Z');
      expect(nextSlotDateTime('weekday-morning', FRIDAY)).toBe('2026-12-15T09:00:00.000Z');
      expect(nextSlotDateTime('weekend-afternoon', FRIDAY)).toBe('2026-12-12T15:00:00.000Z');
      // On a Tuesday, "next Tuesday" is a week later.
      expect(nextSlotDateTime('weekday-evening', new Date('2026-12-15T08:00:00Z'))).toBe(
        '2026-12-22T18:30:00.000Z',
      );
      // Summer time (CEST, UTC+2).
      expect(nextSlotDateTime('weekend-morning', new Date('2026-07-01T10:00:00Z'))).toBe(
        '2026-07-04T08:00:00.000Z',
      );
    });
  });

  describe('ticket stub', () => {
    it('creates one pending ticket per formed group and lists it with usable venues', async () => {
      await world.addVenue({
        city: 'Madrid',
        name: 'Café Uno',
        address: 'Calle 1',
        hostName: 'Lola',
        pricePerPerson: 0,
      });
      await world.addVenue({
        city: 'Madrid',
        name: 'Pricey',
        address: 'Calle 2',
        hostName: 'Pep',
        pricePerPerson: 50,
      });
      for (const n of SEEDED) await simulated(n);
      await signUpComplete();
      await ticketStub.handleGroupFormed(formed[0]!);
      const pending = await ticketStub.listPending();
      expect(pending).toHaveLength(1);
      expect(pending[0]).toMatchObject({
        city: 'Madrid',
        memberCount: 6,
        budgetCap: 10,
        status: 'pending',
      });
      expect(pending[0]!.venues.map((v) => v.name)).toEqual(['Café Uno']);
    });

    it('approving publishes meeting.approved and creates one invitation per member; twice -> already_approved', async () => {
      const venue = await world.addVenue({
        city: 'Madrid',
        name: 'Café Uno',
        address: 'Calle 1',
        hostName: 'Lola',
        pricePerPerson: 0,
      });
      for (const n of SEEDED) await simulated(n);
      const me = await signUpComplete();
      const [ticket] = await ticketStub.listPending();
      expect(await ticketStub.approve(ticket!.ticketId, venue.venueId)).toBe('approved');
      expect(approved).toEqual([
        { ticketId: ticket!.ticketId, groupId: formed[0]!.groupId, venueId: venue.venueId },
      ]);
      expect(await world.countInvitations(ticket!.ticketId)).toBe(6);
      expect(await ticketStub.approve(ticket!.ticketId, venue.venueId)).toBe('already_approved');
      expect(await world.countInvitations(ticket!.ticketId)).toBe(6);
      expect(approved).toHaveLength(1);
      expect(await ticketStub.listPending()).toEqual([]);

      const status = await ticketStub.getStatus(me.participantId);
      expect(status?.state).toBe('invited');
      const invitation = await ticketStub.getInvitation(status!.invitationId!);
      expect(invitation).toMatchObject({
        participantId: me.participantId,
        venueName: 'Café Uno',
        address: 'Calle 1',
        hostName: 'Lola',
        slotDateTime: '2026-12-15T18:30:00.000Z',
      });
    });

    it('rejects an unknown ticket or venue', async () => {
      await expect(ticketStub.approve('missing', 'nope')).rejects.toBeInstanceOf(NotFound);
      await seedVenue();
      for (const n of SEEDED) await simulated(n);
      await signUpComplete();
      const [ticket] = await ticketStub.listPending();
      await expect(ticketStub.approve(ticket!.ticketId, 'no-such-venue')).rejects.toMatchObject({
        field: 'venueId',
      });
      await expect(ticketStub.getInvitation('nope')).rejects.toBeInstanceOf(NotFound);
      expect(await ticketStub.getStatus('nobody')).toBeNull();
    });
  });

  describe('status merge (W4)', () => {
    const provider = (
      state: Parameters<StatusProvider['getStatus']>[0] | null,
    ): StatusProvider => ({
      getStatus: async () => (state ? { state: state as never } : null),
    });

    it('answers out_of_area for city Other without asking any provider', async () => {
      const me = await signUpComplete({ city: 'Other' });
      let asked = false;
      const service = new StatusService({
        identity,
        providers: () => [{ getStatus: async () => ((asked = true), { state: 'invited' }) }],
      });
      expect(await service.getStatus(me.participantId)).toEqual({ state: 'out_of_area' });
      expect(asked).toBe(false);
    });

    it('takes the highest precedence answer: cancelled > invited > not_this_round > waiting', async () => {
      const me = await signUpComplete();
      const ask = (states: Array<string | null>) =>
        new StatusService({ identity, providers: () => states.map(provider) }).getStatus(
          me.participantId,
        );
      expect((await ask(['waiting', 'not_this_round'])).state).toBe('not_this_round');
      expect((await ask(['not_this_round', 'invited', 'waiting'])).state).toBe('invited');
      expect((await ask(['invited', 'cancelled'])).state).toBe('cancelled');
    });

    it('says waiting when no provider answers, and survives a failing provider', async () => {
      const me = await signUpComplete();
      const service = new StatusService({
        identity,
        providers: () => [
          provider(null),
          { getStatus: () => Promise.reject(new Error('provider down')) },
        ],
      });
      expect(await service.getStatus(me.participantId)).toEqual({ state: 'waiting' });
    });
  });
}
