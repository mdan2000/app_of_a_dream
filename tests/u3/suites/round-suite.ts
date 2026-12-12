/**
 * Round service behaviour (FR6.1-FR6.8, US4.1-US4.4), shared by the in-memory unit run
 * (tests/u3/unit/round-memory.test.ts) and the real-Postgres integration run
 * (tests/u3/integration/round.test.ts).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventMap } from '@/contracts/events';
import type { City, Participant } from '@/contracts/identity';
import { resetBus, subscribe } from '@/lib/events';
import { FakeLlm } from '@/lib/llm/fake';
import { IdentityService } from '@/modules/identity/service';
import { ClaudeGrouper, type GroupInput } from '@/modules/matching/claude-grouper';
import { pairKey } from '@/modules/matching/history';
import { matchingConfig } from '@/modules/matching/config';
import { RoundService } from '@/modules/matching/round-service';
import { uniqueEmail } from '../../u1/factories';
import { FRIDAY, simulatedPerson } from '../factories';
import { sentData, slotGroupingClaude } from '../fake-claude';
import type { MatchingWorld } from './world';

export function roundBehaviour(makeWorld: () => MatchingWorld | Promise<MatchingWorld>): void {
  let world: MatchingWorld;
  let identity: IdentityService;
  let formed: Array<EventMap['group.formed']>;
  let ticketsOn: boolean;

  const person = (name: string, overrides: Partial<Participant> = {}) =>
    world.addParticipant(simulatedPerson(name, uniqueEmail('u3'), overrides));
  const people = async (count: number, overrides: Partial<Participant> = {}) => {
    const out: Participant[] = [];
    for (let i = 0; i < count; i += 1) out.push(await person(`P${i}`, overrides));
    return out;
  };
  const venue = (city: City, pricePerPerson = 0) =>
    world.addVenue({
      city,
      name: `${city} venue`,
      address: 'Calle 1',
      hostName: 'Lola',
      pricePerPerson,
    });
  const rounds = (
    grouper: Pick<ClaudeGrouper, 'group'> = new ClaudeGrouper({ llm: new FakeLlm() }),
  ) =>
    new RoundService({
      store: world.store,
      identity,
      venues: world.venues,
      grouper,
      config: matchingConfig(),
      now: () => FRIDAY,
    });
  const groupOf = async (participantId: string) =>
    (await world.listGroups()).filter((g) => g.memberIds.includes(participantId));

  beforeEach(async () => {
    resetBus();
    world = await makeWorld();
    identity = new IdentityService({
      repo: world.identityRepo,
      status: { getStatus: async () => ({ state: 'waiting' }) },
    });
    formed = [];
    ticketsOn = true;
    subscribe('group.formed', async (payload) => {
      if (ticketsOn) await world.createTicket(payload.groupId);
    });
    subscribe('group.formed', (payload) => {
      formed.push(payload);
    });
  });

  it('forms pending groups, saves them with the round, then publishes group.formed', async () => {
    await venue('Madrid');
    const six = await people(6);
    let savedWhenPublished = false;
    subscribe('group.formed', async (payload) => {
      savedWhenPublished = (await world.listGroups()).some((g) => g.groupId === payload.groupId);
    });
    const result = await rounds().runRound('Madrid', 'manual');
    expect(result).not.toBeNull();
    expect(formed).toHaveLength(1);
    expect(savedWhenPublished).toBe(true);
    expect(formed[0]).toMatchObject({
      groupId: result!.groups[0]!.groupId,
      city: 'Madrid',
      sharedSlot: 'weekday-evening',
      slotDateTime: '2026-12-15T18:30:00.000Z',
      budgetCap: 10,
    });
    expect([...formed[0]!.memberIds].sort()).toEqual(six.map((p) => p.participantId).sort());
    expect(formed[0]!.reason.trim()).not.toBe('');
    const [group] = await world.listGroups();
    expect(group).toMatchObject({ status: 'pending', roundId: result!.roundId });
    expect(result!.report).toEqual({
      eligible: 6,
      placed: 6,
      notPlaced: [],
      usedFallback: true,
      batches: 1,
      fallbackBatches: 1,
      repeatPairs: 0,
    });
    expect(await world.store.latestRound('Madrid')).toMatchObject({
      roundId: result!.roundId,
      status: 'finished',
      trigger: 'manual',
      report: { eligible: 6, placed: 6, batches: 1, fallbackBatches: 1 },
    });
  });

  it('adds a grouped person to another group only at a time that does not overlap (FR6.6 as changed by the meetings plan)', async () => {
    await venue('Madrid');
    await people(6);
    const first = await rounds().runRound('Madrid', 'auto');
    const later = await people(2);
    const second = await rounds().runRound('Madrid', 'auto');
    expect(second!.report).toMatchObject({ eligible: 2, placed: 0 });
    expect(formed).toHaveLength(1);

    const groupId = first!.groups[0]!.groupId;
    await world.store.setGroupStatus(groupId, ['pending'], 'approved');
    expect((await rounds().runRound('Madrid', 'auto'))!.report.eligible).toBe(2);

    await world.store.setGroupStatus(groupId, ['pending', 'approved'], 'cancelled');
    const third = await rounds().runRound('Madrid', 'auto');
    expect(third!.report).toMatchObject({ eligible: 8, placed: 8 });
    for (const p of later) {
      const live = (await groupOf(p.participantId)).filter((g) => g.status !== 'cancelled');
      expect(live).toHaveLength(1);
    }
  });

  describe('meetings plan step 6: up to 3 upcoming meetings, none overlapping', () => {
    const live = async (participantId: string) =>
      (await groupOf(participantId)).filter((g) => g.status !== 'cancelled');

    it('places people already in a group into a second one at another time', async () => {
      await venue('Madrid');
      const six = await people(6, { freeSlots: ['weekday-evening', 'weekend-morning'] });
      const first = await rounds().runRound('Madrid', 'auto');
      // Earliest shared slot from Friday: Saturday morning.
      expect(first!.groups[0]!.slotDateTime).toBe('2026-12-12T09:00:00.000Z');
      const second = await rounds().runRound('Madrid', 'auto');
      expect(second!.report).toMatchObject({ eligible: 6, placed: 6 });
      expect(second!.groups[0]!.slotDateTime).toBe('2026-12-15T18:30:00.000Z');
      // Both of their free times are taken now: nobody is left to place.
      const third = await rounds().runRound('Madrid', 'auto');
      expect(third!.report).toMatchObject({ eligible: 0, placed: 0 });
      for (const p of six) {
        const times = (await live(p.participantId)).map((g) => g.slotDateTime).sort();
        expect(times).toEqual(['2026-12-12T09:00:00.000Z', '2026-12-15T18:30:00.000Z']);
      }
    });

    it('stops at 3 upcoming or pending meetings per person', async () => {
      await venue('Madrid');
      const slots = ['weekday-morning', 'weekday-afternoon', 'weekday-evening', 'weekend-morning'];
      const six = await people(6, { freeSlots: slots as Participant['freeSlots'] });
      for (const placed of [6, 6, 6, 0]) {
        const r = await rounds().runRound('Madrid', 'auto');
        expect(r!.report.placed).toBe(placed);
      }
      for (const p of six) expect(await live(p.participantId)).toHaveLength(3);
    });

    it('a meeting ending exactly when the new one starts does not block it; a minute later does', async () => {
      await venue('Madrid');
      const three = await people(3);
      const ids = three.map((p) => p.participantId);
      // weekday-evening from Friday is Tuesday 18:30Z; this one ends at exactly 18:30Z.
      const earlier = await world.addGroup({
        memberIds: ids,
        sharedSlot: 'weekday-afternoon',
        slotDateTime: '2026-12-15T16:30:00.000Z',
        status: 'approved',
      });
      const fits = await rounds().runRound('Madrid', 'manual');
      expect(fits!.report).toMatchObject({ eligible: 3, placed: 3 });
      expect(fits!.groups[0]!.slotDateTime).toBe('2026-12-15T18:30:00.000Z');

      const others = await people(3);
      await world.addGroup({
        memberIds: others.map((p) => p.participantId),
        sharedSlot: 'weekday-afternoon',
        slotDateTime: '2026-12-15T16:31:00.000Z',
        status: 'approved',
      });
      const blocked = await rounds().runRound('Madrid', 'manual');
      expect(blocked!.report.placed).toBe(0);
      for (const p of others) expect(await live(p.participantId)).toHaveLength(1);
      expect(earlier).toEqual(expect.any(String));
    });

    it('a meeting that is over no longer keeps its members out of matching', async () => {
      await venue('Madrid');
      const three = await people(3, { freeSlots: ['weekday-evening'] });
      const ids = three.map((p) => p.participantId);
      // Three meetings this week, all over by Friday: they no longer count towards the 3.
      for (const day of ['07', '08', '09']) {
        await world.addGroup({
          memberIds: ids,
          sharedSlot: 'weekday-evening',
          slotDateTime: `2026-12-${day}T18:30:00.000Z`,
          status: 'approved',
        });
      }
      // They are waiting again (FR6.1), so a new profile in the city triggers a round for them.
      expect(await world.store.groupedIds('Madrid', FRIDAY)).toEqual(new Set());
      expect((await rounds().available('Madrid')).map((p) => p.participantId).sort()).toEqual(
        [...ids].sort(),
      );
      const r = await rounds().runRound('Madrid', 'auto');
      expect(r!.report).toMatchObject({ eligible: 3, placed: 3 });
      expect(r!.groups[0]!.slotDateTime).toBe('2026-12-15T18:30:00.000Z');
      expect(await world.store.groupedIds('Madrid', FRIDAY)).toEqual(new Set(ids));
    });

    it('fairness plan step 7: someone in a meeting still waits for more — missed rounds count, then a +1 at another time', async () => {
      await venue('Madrid');
      const lone = await person('Lone', { freeSlots: ['weekday-evening', 'weekend-morning'] });
      const pair = await people(2, { freeSlots: ['weekend-afternoon'] });
      const mine = await world.addGroup({
        memberIds: [lone.participantId, ...pair.map((p) => p.participantId)],
        sharedSlot: 'weekday-evening',
        slotDateTime: '2026-12-15T18:30:00.000Z',
      });
      const trio = await people(3, { freeSlots: ['weekend-afternoon'] });
      const open = await world.addGroup({
        memberIds: trio.map((p) => p.participantId),
        sharedSlot: 'weekend-morning',
        slotDateTime: '2026-12-12T09:00:00.000Z',
      });
      // Lone met one of the trio in a past meeting: the +1 is reported as one repeated pair.
      await world.addMeeting({
        memberIds: [lone.participantId, trio[0]!.participantId],
        slotDateTime: '2026-12-01T18:30:00.000Z',
        ticketStatus: 'approved',
      });
      for (const missed of [1, 2]) {
        const r = await rounds().runRound('Madrid', 'auto');
        expect(r!.report.notPlaced.map((n) => n.participantId)).toContain(lone.participantId);
        expect(await world.store.getPoolEntry(lone.participantId)).toMatchObject({
          roundsMissed: missed,
          status: 'waiting',
        });
      }
      const third = await rounds().runRound('Madrid', 'auto');
      expect(third!.report).toMatchObject({ placed: 1, repeatPairs: 1 });
      const groups = await world.listGroups();
      expect(groups.find((g) => g.groupId === mine)!.memberIds).toHaveLength(3);
      expect(groups.find((g) => g.groupId === open)!.memberIds).toContain(lone.participantId);
      expect(await world.store.getPoolEntry(lone.participantId)).toBeNull();
    });

    it('fairness plan step 7: a +1 never joins a group at an overlapping time, nor one they are in', async () => {
      await venue('Madrid');
      const lone = await person('Lone', { freeSlots: ['weekday-evening', 'weekend-morning'] });
      const others = await people(2, { freeSlots: ['weekend-afternoon'] });
      // Their own meeting, Saturday 09:00; the only other pending group starts an hour later.
      await world.addGroup({
        memberIds: [lone.participantId, ...others.map((p) => p.participantId)],
        sharedSlot: 'weekend-morning',
        slotDateTime: '2026-12-12T09:00:00.000Z',
      });
      const trio = await people(3, { freeSlots: ['weekend-afternoon'] });
      const clash = await world.addGroup({
        memberIds: trio.map((p) => p.participantId),
        sharedSlot: 'weekend-morning',
        slotDateTime: '2026-12-12T10:00:00.000Z',
      });
      for (let i = 0; i < 3; i += 1) await rounds().runRound('Madrid', 'auto');
      const groups = await world.listGroups();
      expect(groups.find((g) => g.groupId === clash)!.memberIds).toHaveLength(3);
      expect(await world.store.getPoolEntry(lone.participantId)).toMatchObject({
        status: 'not_this_round',
        roundsMissed: 3,
      });
    });

    it('fairness plan step 7: coverage counts people with a meeting who are still available as waiting', async () => {
      await venue('Madrid');
      await people(6, { freeSlots: ['weekday-evening', 'weekend-morning'] });
      await rounds().runRound('Madrid', 'auto');
      // In one meeting (Saturday morning), still free on Tuesday evening.
      expect((await rounds().coverage())[0]!.waiting).toBe(6);
      await rounds().runRound('Madrid', 'auto');
      // Both free times are taken now.
      expect((await rounds().coverage())[0]!.waiting).toBe(0);
    });
  });

  describe('fairness plan step 8: taking a break', () => {
    const pause = (id: string, paused = true) =>
      world.identityRepo.setPaused(id, paused ? FRIDAY : null);

    it('leaves a paused person out of new rounds and the waiting count, and back at once', async () => {
      await venue('Madrid');
      const six = await people(6);
      const away = six[0]!.participantId;
      await pause(away);
      const result = await rounds().runRound('Madrid', 'manual');
      expect(result!.report).toMatchObject({ eligible: 5, placed: 5, notPlaced: [] });
      expect(await groupOf(away)).toEqual([]);
      // Not counted as missing a round either.
      expect(await world.store.getPoolEntry(away)).toBeNull();
      expect((await rounds().coverage())[0]).toMatchObject({ waiting: 0, onBreak: 1 });

      await pause(away, false);
      expect((await rounds().available('Madrid')).map((c) => c.participantId)).toEqual([away]);
      expect((await rounds().coverage())[0]).toMatchObject({ waiting: 1, onBreak: 0 });
    });

    it('keeps their pending group as it is, and never makes them a +1', async () => {
      await venue('Madrid');
      const six = await people(6);
      const first = await rounds().runRound('Madrid', 'auto');
      const late = await person('Late', { budgetMax: 5 });
      for (let i = 0; i < 2; i += 1) await rounds().runRound('Madrid', 'auto');
      expect((await world.store.getPoolEntry(late.participantId))!.roundsMissed).toBe(2);
      await pause(late.participantId);
      await pause(six[0]!.participantId);
      await rounds().runRound('Madrid', 'auto');
      const group = (await world.listGroups()).find(
        (g) => g.groupId === first!.groups[0]!.groupId,
      )!;
      expect(group.status).toBe('pending');
      expect(group.memberIds).toHaveLength(6);
      expect(group.memberIds).toContain(six[0]!.participantId);
      expect(group.memberIds).not.toContain(late.participantId);
      expect((await world.store.getPoolEntry(late.participantId))!.roundsMissed).toBe(2);
    });
  });

  describe('fairness plan step 1: meeting history', () => {
    const sorted = (ids: string[]) => [...ids].sort();

    it('loads approved meetings with the members who did not decline, among the given people', async () => {
      const [a, b, c, d, outsider] = (await people(5)).map((p) => p.participantId) as [
        string,
        string,
        string,
        string,
        string,
      ];
      const first = new Date('2026-12-01T10:00:00Z');
      const second = new Date('2026-12-05T10:00:00Z');
      await world.addMeeting({
        memberIds: [a, b, c, outsider],
        slotDateTime: '2026-12-02T18:30:00.000Z',
        ticketStatus: 'approved',
        approvedAt: first,
        accepted: [a],
        declined: [c],
      });
      await world.addMeeting({
        memberIds: [a, d, outsider],
        slotDateTime: '2026-12-20T18:30:00.000Z',
        ticketStatus: 'approved',
        approvedAt: second,
        removed: [d],
      });
      // Never approved, or cancelled: not a meeting anyone had.
      await world.addMeeting({
        memberIds: [b, c, d],
        slotDateTime: '2026-12-22T18:30:00.000Z',
        ticketStatus: 'pending',
      });
      await world.addMeeting({
        memberIds: [a, b, d],
        slotDateTime: '2026-12-23T18:30:00.000Z',
        ticketStatus: 'cancelled',
        approvedAt: second,
      });

      const history = await world.store.meetingHistory([a, b, c, d]);
      const view = history
        .map((m) => ({ attendeeIds: sorted(m.attendeeIds), approvedAt: m.approvedAt }))
        .sort((x, y) => x.approvedAt.localeCompare(y.approvedAt));
      expect(view).toEqual([
        { attendeeIds: sorted([a, b]), approvedAt: first.toISOString() },
        { attendeeIds: [a], approvedAt: second.toISOString() },
      ]);
    });

    it('is empty for nobody and for people without meetings', async () => {
      const [a] = await people(1);
      expect(await world.store.meetingHistory([])).toEqual([]);
      expect(await world.store.meetingHistory([a!.participantId])).toEqual([]);
    });
  });

  it('fairness plan step 2: the grouper gets people fewest meetings first, with who already met', async () => {
    await venue('Madrid');
    const vet = (await person('Vet')).participantId;
    const reg = (await person('Reg')).participantId;
    const fresh = (await person('New')).participantId;
    const away = (await people(2, { city: 'Sevilla' })).map((p) => p.participantId);
    // Past meetings: they count, but do not block a new one.
    await world.addMeeting({
      memberIds: [vet, reg, away[0]!],
      slotDateTime: '2026-12-01T18:30:00.000Z',
      ticketStatus: 'approved',
      approvedAt: new Date('2026-11-30T10:00:00Z'),
    });
    await world.addMeeting({
      memberIds: [vet, ...away],
      slotDateTime: '2026-12-03T18:30:00.000Z',
      ticketStatus: 'approved',
      approvedAt: new Date('2026-12-02T10:00:00Z'),
    });
    let seen: GroupInput | null = null;
    const capture = {
      group: async (input: GroupInput) => {
        seen = input;
        return { groups: [], usedFallback: false, batches: 0, fallbackBatches: 0 };
      },
    };
    await rounds(capture).runRound('Madrid', 'manual');
    const got = seen as GroupInput | null;
    expect(got!.candidates.map((c) => [c.participantId, c.meetingCount])).toEqual([
      [fresh, 0],
      [reg, 1],
      [vet, 2],
    ]);
    expect(got!.candidates[2]!.waitingSince).toBe('2026-12-02T10:00:00.000Z');
    expect(got!.ctx.metBefore?.has(pairKey(vet, reg))).toBe(true);
    expect(got!.ctx.metBefore?.has(pairKey(fresh, reg))).toBe(false);
  });

  it('fairness plan step 6: the coverage report counts pairs placed together again', async () => {
    await venue('Madrid');
    const six = (await people(6)).map((p) => p.participantId);
    // Three of them met in an earlier meeting (3 pairs); one of a second meeting declined.
    await world.addMeeting({
      memberIds: six.slice(0, 3),
      slotDateTime: '2026-12-01T18:30:00.000Z',
      ticketStatus: 'approved',
    });
    await world.addMeeting({
      memberIds: six.slice(3),
      slotDateTime: '2026-12-02T18:30:00.000Z',
      ticketStatus: 'approved',
      declined: [six[5]!],
    });
    const result = await rounds().runRound('Madrid', 'manual');
    // Six people make one group: nobody is left out to avoid a repeat (FR6.4).
    expect(result!.report).toMatchObject({ eligible: 6, placed: 6, repeatPairs: 4 });
  });

  it('runs one round at a time per city (AC4.1.2)', async () => {
    await venue('Madrid');
    await people(6);
    const lock = { trigger: 'auto' as const, now: FRIDAY, staleBefore: new Date(0) };
    const held = await world.store.startRound({ city: 'Madrid', ...lock });
    expect(held).toEqual(expect.any(String));
    expect(await world.store.startRound({ city: 'Madrid', ...lock })).toBeNull();
    expect(await world.store.startRound({ city: 'Sevilla', ...lock })).toEqual(expect.any(String));
    expect(await rounds().runRound('Madrid', 'manual')).toBeNull();
    expect(formed).toHaveLength(0);

    await world.store.finishRound(held!, FRIDAY);
    expect(await rounds().runRound('Madrid', 'manual')).not.toBeNull();
    expect(formed).toHaveLength(1);
  });

  it('takes over a round left running by a crashed process', async () => {
    await venue('Madrid');
    await people(6);
    const tenMinutesAgo = new Date(FRIDAY.getTime() - 10 * 60_000);
    const stale = await world.store.startRound({
      city: 'Madrid',
      trigger: 'auto',
      now: tenMinutesAgo,
      staleBefore: new Date(0),
    });
    const result = await rounds().runRound('Madrid', 'manual');
    expect(result).not.toBeNull();
    expect(await world.store.latestRound('Madrid', 'failed')).toMatchObject({ roundId: stale });
  });

  it('records each person it could not place with a reason and counts the missed round (FR6.8)', async () => {
    await venue('Madrid', 5);
    await people(5);
    const morning = await person('Mora', { freeSlots: ['weekend-morning'] });
    const poor = await person('Pobre', { budgetMax: 0 });
    const result = await rounds().runRound('Madrid', 'auto');
    expect(result!.report.eligible).toBe(7);
    expect(result!.report.placed).toBe(5);
    expect(result!.report.notPlaced).toEqual(
      expect.arrayContaining([
        {
          participantId: morning.participantId,
          name: 'Mora',
          reason: 'no_shared_slot',
          status: 'waiting',
        },
        { participantId: poor.participantId, name: 'Pobre', reason: 'no_venue', status: 'waiting' },
      ]),
    );
    expect(await world.store.getPoolEntry(morning.participantId)).toMatchObject({
      roundsMissed: 1,
      status: 'waiting',
      city: 'Madrid',
    });
    const placedId = formed[0]!.memberIds[0]!;
    expect(await world.store.getPoolEntry(placedId)).toBeNull();
  });

  it('after 2 missed rounds puts a person into the best-fitting pending group as +1 (FR6.4, AC4.3.2)', async () => {
    await venue('Madrid');
    await people(6);
    const first = await rounds().runRound('Madrid', 'auto');
    const groupId = first!.groups[0]!.groupId;
    const late = await person('Lola', { budgetMax: 5 });
    const odd = await person('Odd', { freeSlots: ['weekend-morning'] });

    for (const missed of [1, 2]) {
      const r = await rounds().runRound('Madrid', 'auto');
      expect(r!.report.placed).toBe(0);
      expect((await world.store.getPoolEntry(late.participantId))!.roundsMissed).toBe(missed);
    }
    const third = await rounds().runRound('Madrid', 'auto');
    expect(third!.report.placed).toBe(1);
    const group = (await world.listGroups()).find((g) => g.groupId === groupId)!;
    expect(group.memberIds).toHaveLength(7);
    expect(group.memberIds).toContain(late.participantId);
    expect(group.budgetCap).toBe(5);
    expect(await world.store.getPoolEntry(late.participantId)).toBeNull();
    // Nobody fits the odd one: "Not this round", named in the coverage report (AC4.3.3).
    expect(third!.report.notPlaced).toEqual([
      {
        participantId: odd.participantId,
        name: 'Odd',
        reason: 'no_group_fits',
        status: 'not_this_round',
      },
    ]);
    expect(await world.store.getPoolEntry(odd.participantId)).toMatchObject({
      status: 'not_this_round',
      roundsMissed: 3,
    });
    expect(formed).toHaveLength(1);
  });

  it('+1 never goes into a full (15) or an approved group', async () => {
    await venue('Madrid');
    await people(15);
    await people(6, { freeSlots: ['weekend-morning'] });
    const first = await rounds().runRound('Madrid', 'auto');
    expect(first!.groups.map((g) => g.memberIds.length).sort((a, b) => a - b)).toEqual([6, 15]);
    const small = first!.groups.find((g) => g.memberIds.length === 6)!;
    await world.store.setGroupStatus(small.groupId, ['pending'], 'approved');
    const lone = await person('Lone', { freeSlots: ['weekday-evening', 'weekend-morning'] });
    for (let i = 0; i < 3; i += 1) await rounds().runRound('Madrid', 'auto');
    expect(await world.store.getPoolEntry(lone.participantId)).toMatchObject({
      status: 'not_this_round',
    });
    expect(await groupOf(lone.participantId)).toEqual([]);
  });

  it('+1 never goes into a group whose meeting has already started', async () => {
    await venue('Madrid');
    const trio = await people(3, { freeSlots: ['weekend-afternoon'] });
    const past = await world.addGroup({
      memberIds: trio.map((p) => p.participantId),
      sharedSlot: 'weekday-morning',
      slotDateTime: '2026-12-10T08:00:00.000Z',
    });
    const lone = await person('Lone', { freeSlots: ['weekday-morning'] });
    for (let i = 0; i < 3; i += 1) await rounds().runRound('Madrid', 'auto');
    expect(await world.store.getPoolEntry(lone.participantId)).toMatchObject({
      status: 'not_this_round',
    });
    const group = (await world.listGroups()).find((g) => g.groupId === past)!;
    expect(group.memberIds).not.toContain(lone.participantId);
  });

  it('re-pools the members of a group whose ticket never came (C3 recovery)', async () => {
    await venue('Madrid');
    const six = await people(6);
    ticketsOn = false;
    const first = await rounds().runRound('Madrid', 'auto');
    ticketsOn = true;
    const second = await rounds().runRound('Madrid', 'auto');
    expect(second!.report).toMatchObject({ eligible: 6, placed: 6 });
    const groups = await world.listGroups();
    expect(groups.find((g) => g.groupId === first!.groups[0]!.groupId)!.status).toBe('cancelled');
    for (const p of six) {
      expect((await groupOf(p.participantId)).filter((g) => g.status === 'pending')).toHaveLength(
        1,
      );
    }
  });

  it('marks the round failed and frees the city when grouping throws', async () => {
    await venue('Madrid');
    await people(6);
    const broken = { group: () => Promise.reject(new Error('boom')) };
    await expect(rounds(broken).runRound('Madrid', 'auto')).rejects.toThrow('boom');
    expect(await world.store.latestRound('Madrid')).toMatchObject({ status: 'failed' });
    expect(await rounds().runRound('Madrid', 'auto')).not.toBeNull();
  });

  it("keeps Claude's groups and reasons when its output is valid", async () => {
    await venue('Madrid');
    await people(6);
    const result = await rounds(new ClaudeGrouper({ llm: slotGroupingClaude() })).runRound(
      'Madrid',
      'auto',
    );
    expect(result!.report.usedFallback).toBe(false);
    expect(formed[0]!.reason).toBe('You share interests and goals in AI products.');
  });

  it('saves how many of the batches fell back, and shows it in coverage (plan steps 5-6)', async () => {
    await venue('Madrid');
    await people(4, { freeSlots: ['weekday-morning'] });
    await people(4, { freeSlots: ['weekend-evening'] });
    const halfBroken = new FakeLlm((request) => {
      const data = sentData(request);
      if (data.candidates[0]!.freeSlots[0] === 'weekday-morning') return { text: 'not json' };
      const json = {
        groups: [{ memberIds: data.candidates.map((c) => c.id), reason: 'You all like tea.' }],
      };
      return { text: JSON.stringify(json), json };
    });
    const result = await rounds(new ClaudeGrouper({ llm: halfBroken })).runRound(
      'Madrid',
      'manual',
    );
    expect(result!.report).toMatchObject({ usedFallback: true, batches: 2, fallbackBatches: 1 });
    const [row] = await rounds().coverage();
    expect(row!.lastRound).toMatchObject({ usedFallback: true, batches: 2, fallbackBatches: 1 });
  });

  it('reports coverage for every demo city (C8, AC4.4.1)', async () => {
    await venue('Madrid');
    await people(6);
    const odd = await person('Odd', { freeSlots: ['weekend-morning'] });
    await rounds().runRound('Madrid', 'auto');
    const rows = await rounds().coverage();
    expect(rows.map((r) => r.city)).toEqual(['Madrid', 'Barcelona', 'Valencia', 'Sevilla']);
    expect(rows[0]).toMatchObject({
      city: 'Madrid',
      waiting: 1,
      eligible: 7,
      placed: 6,
      notPlaced: [
        {
          participantId: odd.participantId,
          name: 'Odd',
          reason: 'no_shared_slot',
          status: 'waiting',
        },
      ],
      running: false,
      lastRound: {
        status: 'finished',
        trigger: 'auto',
        usedFallback: true,
        batches: 1,
        fallbackBatches: 1,
      },
    });
    expect(rows[3]).toEqual({
      city: 'Sevilla',
      waiting: 0,
      onBreak: 0,
      eligible: 0,
      placed: 0,
      notPlaced: [],
      running: false,
      lastRound: null,
    });
  });
}
