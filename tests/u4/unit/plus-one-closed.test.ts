/**
 * The in-memory stores follow the Postgres rules of tests/u4/integration/u3-u4-race.test.ts:
 * a +1 never lands on a group whose ticket U4 already approved, and approval always invites the
 * group as it is now (members and cap), not as the caller read it.
 */
import { beforeEach, expect, it } from 'vitest';
import { ValidationError } from '@/lib/errors';
import type { RoundCommit } from '@/modules/matching/store';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';

let m: ReturnType<typeof memoryMatchingWorld>;
let groupId: string;
let ticketId: string;
let fourth: string;
let dear: string;
let cheap: string;

beforeEach(async () => {
  m = memoryMatchingWorld();
  const people = await Promise.all(
    [1, 2, 3, 4].map((n) => m.addParticipant({ name: `P${n}`, email: `p${n}@x.test` })),
  );
  fourth = people[3]!.participantId;
  groupId = 'g1';
  m.world.groups.push({
    groupId,
    city: 'Madrid',
    memberIds: people.slice(0, 3).map((p) => p.participantId),
    sharedSlot: 'weekday-evening',
    slotDateTime: '2027-01-14T18:00:00.000Z',
    budgetCap: 10,
    reason: 'Evenings',
    status: 'pending',
    roundId: null,
    createdAt: new Date(),
  });
  await m.world.createTicketIfAbsent(groupId);
  ticketId = m.world.tickets[0]!.ticketId;
  const venue = (name: string, pricePerPerson: number) =>
    m.addVenue({ city: 'Madrid', name, address: name, hostName: 'h', pricePerPerson });
  dear = (await venue('Dear', 8)).venueId;
  cheap = (await venue('Cheap', 5)).venueId;
  await m.store.addToPool([fourth], 'Madrid');
});

async function round(): Promise<RoundCommit> {
  const roundId = (await m.store.startRound({
    city: 'Madrid',
    trigger: 'manual',
    now: new Date(),
    staleBefore: new Date(0),
  }))!;
  return {
    roundId,
    city: 'Madrid',
    newGroups: [],
    plusOnes: [
      {
        groupId,
        participantId: fourth,
        budgetCap: 5,
        ifClosed: {
          missed: {
            participantId: fourth,
            city: 'Madrid',
            roundsMissed: 3,
            status: 'not_this_round',
          },
          notPlaced: {
            participantId: fourth,
            name: 'P4',
            reason: 'no_group_fits',
            status: 'not_this_round',
          },
        },
      },
    ],
    placedIds: [fourth],
    missed: [],
    report: {
      eligible: 1,
      placed: 1,
      notPlaced: [],
      usedFallback: true,
      batches: 1,
      fallbackBatches: 1,
    },
  };
}

it('skips a +1 into a group whose ticket is approved and keeps the person in the pool', async () => {
  expect(await m.world.approveTicket(ticketId, dear)).toBe(true);
  const { report } = await m.store.commitRound(await round());
  expect(report).toMatchObject({ placed: 0, notPlaced: [{ participantId: fourth }] });
  expect(m.world.groups[0]!.memberIds).toHaveLength(3);
  expect(m.world.groups[0]!.budgetCap).toBe(10);
  expect(await m.store.getPoolEntry(fourth)).toMatchObject({ status: 'not_this_round' });
});

it('after a +1, approval judges the venue on the new cap and invites all four', async () => {
  const { report } = await m.store.commitRound(await round());
  expect(report.placed).toBe(1);
  await expect(m.world.approveTicket(ticketId, dear)).rejects.toBeInstanceOf(ValidationError);
  expect(m.world.invitations).toHaveLength(0);
  expect(await m.world.approveTicket(ticketId, cheap)).toBe(true);
  expect(m.world.invitations.map((i) => i.participantId)).toContain(fourth);
  expect(m.world.invitations).toHaveLength(4);
});
