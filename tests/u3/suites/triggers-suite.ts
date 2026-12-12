/**
 * Triggers and C3 event handlers (FR6.1, AC4.1.1-AC4.1.2, FR6.4, FR6.6), shared by the in-memory
 * unit run and the real-Postgres integration run.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventMap } from '@/contracts/events';
import type { Participant } from '@/contracts/identity';
import { publish, resetBus, subscribe } from '@/lib/events';
import { FakeLlm } from '@/lib/llm/fake';
import { IdentityService } from '@/modules/identity/service';
import { ClaudeGrouper } from '@/modules/matching/claude-grouper';
import { matchingConfig, type MatchingConfig } from '@/modules/matching/config';
import { RoundService } from '@/modules/matching/round-service';
import { MatchingTriggers } from '@/modules/matching/triggers';
import { completeProfile, uniqueEmail } from '../../u1/factories';
import { FRIDAY, simulatedPerson } from '../factories';
import type { MatchingWorld } from './world';

export function triggersBehaviour(makeWorld: () => MatchingWorld | Promise<MatchingWorld>): void {
  let world: MatchingWorld;
  let identity: IdentityService;
  let rounds: RoundService;
  let formed: Array<EventMap['group.formed']>;

  const setup = (config: Partial<MatchingConfig> = {}) => {
    resetBus();
    rounds = new RoundService({
      store: world.store,
      identity,
      venues: world.venues,
      grouper: new ClaudeGrouper({ llm: new FakeLlm() }),
      config: { ...matchingConfig(), ...config },
      now: () => FRIDAY,
    });
    new MatchingTriggers({
      store: world.store,
      rounds,
      config: { ...matchingConfig(), ...config },
      now: () => FRIDAY,
    }).subscribeAll();
    formed = [];
    subscribe('group.formed', async (payload) => {
      await world.createTicket(payload.groupId);
      formed.push(payload);
    });
  };

  const seeded = async (count: number, overrides: Partial<Participant> = {}) => {
    const out: Participant[] = [];
    for (let i = 0; i < count; i += 1) {
      out.push(
        await world.addParticipant(simulatedPerson(`S${i}`, uniqueEmail('seed'), overrides)),
      );
    }
    return out;
  };

  /** A new person signs in and completes the profile, which publishes profile.completed. */
  const completes = async () => {
    const p = await identity.signInParticipant({ name: 'Rafael', email: uniqueEmail() });
    return identity.updateProfile({
      participantId: p.participantId,
      patch: completeProfile({ budgetMax: 15 }),
      source: 'chat',
    });
  };

  /** Runs a round over 6 people and returns its group. */
  const formedGroup = async () => {
    await seeded(5);
    const me = await completes();
    expect(formed).toHaveLength(1);
    return { me, group: formed[0]! };
  };

  beforeEach(async () => {
    world = await makeWorld();
    identity = new IdentityService({
      repo: world.identityRepo,
      status: { getStatus: async () => ({ state: 'waiting' }) },
    });
    await world.addVenue({
      city: 'Madrid',
      name: 'Biblioteca Café',
      address: 'Calle de Atocha 10',
      hostName: 'Lucía',
      pricePerPerson: 0,
    });
    setup();
  });

  describe('profile.completed (FR6.1, AC4.1.1)', () => {
    it('adds the person to the pool and waits below the threshold', async () => {
      await seeded(4);
      const me = await completes();
      expect(formed).toHaveLength(0);
      expect(await world.store.getPoolEntry(me.participantId)).toMatchObject({
        status: 'waiting',
        roundsMissed: 0,
        city: 'Madrid',
      });
      expect(await world.store.latestRound('Madrid')).toBeNull();
    });

    it("someone who moves to another city joins that city's pool and can start its round", async () => {
      await world.addVenue({
        city: 'Barcelona',
        name: 'Biblioteca Sant Antoni',
        address: 'Carrer del Comte Borrell 44',
        hostName: 'Pau',
        pricePerPerson: 0,
      });
      await seeded(5, { city: 'Barcelona' });
      const me = await completes();
      expect(await world.store.getPoolEntry(me.participantId)).toMatchObject({ city: 'Madrid' });
      await identity.updateProfile({
        participantId: me.participantId,
        patch: { city: 'Barcelona' },
        source: 'edit',
      });
      expect(formed).toHaveLength(1);
      expect(formed[0]).toMatchObject({ city: 'Barcelona' });
      expect(formed[0]!.memberIds).toContain(me.participantId);
    });

    it('starts an automatic round when 6 complete, ungrouped people are waiting', async () => {
      const { me, group } = await formedGroup();
      expect(group.memberIds).toContain(me.participantId);
      expect(group.memberIds).toHaveLength(6);
      expect(group).toMatchObject({
        city: 'Madrid',
        sharedSlot: 'weekday-evening',
        budgetCap: 10,
        slotDateTime: '2026-12-15T18:30:00.000Z',
      });
      expect(await world.store.latestRound('Madrid')).toMatchObject({ trigger: 'auto' });
      expect(await world.store.getPoolEntry(me.participantId)).toBeNull();
    });

    it('uses the configured threshold', async () => {
      setup({ roundThreshold: 3 });
      await seeded(2);
      await completes();
      expect(formed).toHaveLength(1);
      expect(formed[0]!.memberIds).toHaveLength(3);
    });

    it('fairness plan step 7: people in a meeting who are still available count toward the threshold', async () => {
      const five = await seeded(5, { freeSlots: ['weekday-evening', 'weekend-morning'] });
      await world.addGroup({
        memberIds: five.map((p) => p.participantId),
        sharedSlot: 'weekend-morning',
        slotDateTime: '2026-12-12T09:00:00.000Z',
      });
      const me = await completes();
      expect(formed).toHaveLength(1);
      expect([...formed[0]!.memberIds].sort()).toEqual(
        [...five.map((p) => p.participantId), me.participantId].sort(),
      );
      expect(formed[0]!.slotDateTime).toBe('2026-12-15T18:30:00.000Z');
    });

    it('fairness plan step 8: people taking a break do not count toward the threshold', async () => {
      const five = await seeded(5);
      await world.identityRepo.setPaused(five[0]!.participantId, FRIDAY);
      await completes();
      expect(formed).toHaveLength(0);
    });

    it('ignores a person already in a group (idempotent)', async () => {
      const { me } = await formedGroup();
      await publish('profile.completed', { participantId: me.participantId, city: 'Madrid' });
      expect(formed).toHaveLength(1);
      expect(await world.store.getPoolEntry(me.participantId)).toBeNull();
    });

    it('does not start a second round while one is running (AC4.1.2)', async () => {
      await seeded(5);
      const held = await world.store.startRound({
        city: 'Madrid',
        trigger: 'manual',
        now: FRIDAY,
        staleBefore: new Date(0),
      });
      const me = await completes();
      expect(formed).toHaveLength(0);
      expect(await world.store.getPoolEntry(me.participantId)).toMatchObject({ status: 'waiting' });
      expect(await world.store.latestRound('Madrid')).toMatchObject({
        roundId: held,
        status: 'running',
      });
    });
  });

  describe('U4 events (C3)', () => {
    it('member.released takes the person out of the group and back to the pool', async () => {
      const { me, group } = await formedGroup();
      const released = {
        ticketId: 't1',
        groupId: group.groupId,
        participantId: me.participantId,
        reason: 'declined' as const,
      };
      await publish('member.released', released);
      await publish('member.released', released);
      const after = await world.store.getGroup(group.groupId);
      expect(after!.memberIds).not.toContain(me.participantId);
      expect(after!.memberIds).toHaveLength(5);
      expect(await world.store.getPoolEntry(me.participantId)).toMatchObject({
        status: 'waiting',
        roundsMissed: 0,
      });
      expect((await world.store.groupedIds('Madrid', FRIDAY)).has(me.participantId)).toBe(false);
    });

    it('member.rejoined puts the person back in the group, once (meetings plan step 2)', async () => {
      const { me, group } = await formedGroup();
      const ids = { ticketId: 't1', groupId: group.groupId, participantId: me.participantId };
      await publish('member.released', { ...ids, reason: 'declined' });
      await publish('member.rejoined', ids);
      await publish('member.rejoined', ids);
      const after = await world.store.getGroup(group.groupId);
      expect(after!.memberIds.filter((id) => id === me.participantId)).toHaveLength(1);
      expect(after!.memberIds).toHaveLength(6);
      expect((await world.store.groupedIds('Madrid', FRIDAY)).has(me.participantId)).toBe(true);
      await publish('member.rejoined', { ...ids, groupId: 'nope' });
    });

    it('meeting.rescheduled moves a live group to the new slot and time (meetings plan step 5)', async () => {
      const { group } = await formedGroup();
      const moved = {
        ticketId: 't1',
        groupId: group.groupId,
        sharedSlot: 'weekend-morning' as const,
        slotDateTime: '2026-12-12T09:00:00.000Z',
      };
      await publish('meeting.rescheduled', moved);
      expect(await world.store.getGroup(group.groupId)).toMatchObject({
        sharedSlot: 'weekend-morning',
        slotDateTime: '2026-12-12T09:00:00.000Z',
      });
      await world.store.setGroupStatus(group.groupId, ['pending'], 'cancelled');
      await publish('meeting.rescheduled', { ...moved, slotDateTime: '2026-12-19T09:00:00.000Z' });
      expect((await world.store.getGroup(group.groupId))!.slotDateTime).toBe(
        '2026-12-12T09:00:00.000Z',
      );
      await publish('meeting.rescheduled', { ...moved, groupId: 'nope' });
    });

    it('meeting.cancelled cancels the group and re-pools the remaining members', async () => {
      const { me, group } = await formedGroup();
      const remaining = group.memberIds.filter((id) => id !== me.participantId);
      const cancelled = { ticketId: 't1', groupId: group.groupId, remainingMemberIds: remaining };
      await publish('meeting.cancelled', cancelled);
      await publish('meeting.cancelled', cancelled);
      expect((await world.store.getGroup(group.groupId))!.status).toBe('cancelled');
      for (const id of remaining) {
        expect(await world.store.getPoolEntry(id)).toMatchObject({ status: 'waiting' });
      }
      expect(await world.store.getPoolEntry(me.participantId)).toBeNull();
      expect((await world.store.groupedIds('Madrid', FRIDAY)).size).toBe(0);
    });

    it('meeting.cancelled leaves alone a member who is already in another live group', async () => {
      const { group } = await formedGroup();
      const [first] = group.memberIds;
      await world.store.setGroupStatus(group.groupId, ['pending'], 'cancelled');
      await world.store.returnToPool(group.memberIds, 'Madrid');
      await rounds.runRound('Madrid', 'manual');
      expect(formed).toHaveLength(2);
      await publish('meeting.cancelled', {
        ticketId: 't1',
        groupId: group.groupId,
        remainingMemberIds: [first!],
      });
      expect(await world.store.getPoolEntry(first!)).toBeNull();
    });

    it('meeting.approved marks the group approved, once; a cancelled group stays cancelled', async () => {
      const { group } = await formedGroup();
      const approved = { ticketId: 't1', groupId: group.groupId, venueId: 'v1' };
      await publish('meeting.approved', approved);
      await publish('meeting.approved', approved);
      expect((await world.store.getGroup(group.groupId))!.status).toBe('approved');
      await publish('meeting.cancelled', {
        ticketId: 't1',
        groupId: group.groupId,
        remainingMemberIds: [],
      });
      await publish('meeting.approved', approved);
      expect((await world.store.getGroup(group.groupId))!.status).toBe('cancelled');
    });

    it('ignores events for an unknown group', async () => {
      await publish('meeting.approved', { ticketId: 't', groupId: 'nope', venueId: 'v' });
      await publish('meeting.cancelled', {
        ticketId: 't',
        groupId: 'nope',
        remainingMemberIds: ['x'],
      });
      await publish('member.released', {
        ticketId: 't',
        groupId: 'nope',
        participantId: 'x',
        reason: 'declined',
      });
      expect(await world.store.getPoolEntry('x')).toBeNull();
    });
  });
}
