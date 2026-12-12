/**
 * U3 +1 fallback versus U4 approval on real Postgres, in both orders (Codex handoff, 0caeda2).
 *
 * A pending Madrid group of three (cap 10 EUR) has a ticket. A fourth person with a 5 EUR cap is
 * the +1 of a U3 round that read the group while it was still open.
 *   1. The round commits while an approval is between reading the ticket and writing: the stale
 *      8 EUR booking is refused with no invitations; a 5 EUR venue then invites all four once.
 *   2. The approval lands first: the stale round leaves the approved group of three and its cap
 *      alone, and the fourth person stays in the pool, not counted as placed.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Participant } from '@/contracts/identity';
import { prisma } from '@/lib/db';
import { ValidationError } from '@/lib/errors';
import { PrismaMatchingStore } from '@/modules/matching/prisma-store';
import type { RoundCommit } from '@/modules/matching/store';
import { MatchingTriggers } from '@/modules/matching/triggers';
import { loggingNotifications } from '@/modules/meetings/notifications-fake';
import { PrismaMeetingsStore } from '@/modules/meetings/prisma-store';
import { MeetingsService } from '@/modules/meetings/service';
import type { MeetingsStore } from '@/modules/meetings/types';

const matching = new PrismaMatchingStore(prisma);
const identity = {
  getParticipant: async (participantId: string) =>
    ({ participantId, invitationChannel: 'app' }) as Participant,
};

function meetings(store: MeetingsStore = new PrismaMeetingsStore(prisma)) {
  return new MeetingsService({ store, identity, notifications: loggingNotifications });
}

let groupId: string;
let ticketId: string;
let memberIds: string[];
let fourth: string;
let dear: string;
let cheap: string;

beforeEach(async () => {
  const people = await Promise.all(
    [1, 2, 3, 4].map((n) =>
      prisma.participant.create({
        data: { name: `P${n}`, email: `race-${n}@example.test`, city: 'Madrid' },
      }),
    ),
  );
  memberIds = people.slice(0, 3).map((p) => p.participantId);
  fourth = people[3]!.participantId;
  groupId = (
    await prisma.matchGroup.create({
      data: {
        city: 'Madrid',
        memberIds,
        sharedSlot: 'weekday_evening',
        slotDateTime: new Date('2027-01-14T18:00:00Z'),
        budgetCap: 10,
        reason: 'Evenings',
      },
    })
  ).groupId;
  const store = new PrismaMeetingsStore(prisma);
  await store.createTicketIfAbsent(groupId);
  ticketId = (await store.listTickets('pending'))[0]!.ticketId;
  const venue = (name: string, pricePerPerson: number) =>
    prisma.venue.create({
      data: { city: 'Madrid', name, address: `${name} 1`, hostName: 'Lola', pricePerPerson },
    });
  dear = (await venue('Dear', 8)).venueId;
  cheap = (await venue('Cheap', 5)).venueId;
  await matching.addToPool([fourth], 'Madrid');
});

/** The round U3 computed while the group was open: the fourth person joins it, cap down to 5. */
async function staleRound(): Promise<RoundCommit> {
  const roundId = (await matching.startRound({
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

const invited = async () =>
  (await prisma.invitation.findMany({ where: { ticketId } })).map((i) => i.participantId).sort();

describe('U3 +1 and U4 approval on the same group', () => {
  it('order 1: a +1 committed mid-approval refuses the stale venue, then invites all four once', async () => {
    const commit = await staleRound();

    // Pause approve() after it has read the ticket (cap 10, three members).
    const real = new PrismaMeetingsStore(prisma);
    let reached!: () => void;
    const atBoundary = new Promise<void>((resolve) => (reached = resolve));
    let resume!: () => void;
    const gate = new Promise<void>((resolve) => (resume = resolve));
    const paused = Object.assign(Object.create(real) as PrismaMeetingsStore, {
      findVenue: async (venueId: string) => {
        reached();
        await gate;
        return real.findVenue(venueId);
      },
    });
    const approving = meetings(paused).approve(ticketId, dear);
    await atBoundary;

    const saved = await matching.commitRound(commit);
    expect(saved.report.placed).toBe(1);
    resume();
    await expect(approving).rejects.toBeInstanceOf(ValidationError);

    // Nothing was written by the refused approval.
    expect(await invited()).toEqual([]);
    expect((await prisma.meetingTicket.findUnique({ where: { ticketId } }))!.status).toBe(
      'pending',
    );
    const group = (await prisma.matchGroup.findUnique({ where: { groupId } }))!;
    expect(group.memberIds).toHaveLength(4);
    expect(group.budgetCap).toBe(5);

    // An affordable venue for the group as it is now invites all four, exactly once.
    const service = meetings();
    const results = await Promise.all([
      service.approve(ticketId, cheap),
      service.approve(ticketId, cheap),
    ]);
    expect(results.sort()).toEqual(['already_approved', 'approved']);
    expect(await invited()).toEqual([...memberIds, fourth].sort());
  });

  it('order 2: an approved group keeps its three members and cap; the +1 stays in the pool', async () => {
    const commit = await staleRound();
    // U3's handler marks the group approved on meeting.approved.
    new MatchingTriggers({
      store: matching,
      rounds: { available: async () => [], runRound: async () => null },
      config: { roundThreshold: 100 },
    }).subscribeAll();

    expect(await meetings().approve(ticketId, dear)).toBe('approved');
    expect((await prisma.matchGroup.findUnique({ where: { groupId } }))!.status).toBe('approved');

    const saved = await matching.commitRound(commit);

    const group = (await prisma.matchGroup.findUnique({ where: { groupId } }))!;
    expect(group.memberIds.sort()).toEqual([...memberIds].sort());
    expect(group.budgetCap).toBe(10);
    expect(await invited()).toEqual([...memberIds].sort());
    // The fourth person was not placed: still in the pool, eligible for the next round.
    expect(saved.report).toMatchObject({ placed: 0, notPlaced: [{ participantId: fourth }] });
    expect(await matching.getPoolEntry(fourth)).toMatchObject({
      participantId: fourth,
      status: 'not_this_round',
    });
    const round = (await prisma.matchingRound.findUnique({ where: { roundId: commit.roundId } }))!;
    expect(round.placed).toBe(0);
    expect(await matching.groupedIds('Madrid', new Date())).not.toContain(fourth);
  });

  it('reads the committed ticket when the round waits on the approval lock', async () => {
    const commit = await staleRound();
    let saving!: ReturnType<typeof matching.commitRound>;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT group_id FROM match_group WHERE group_id = ${groupId} FOR UPDATE`;
      await tx.meetingTicket.update({
        where: { ticketId },
        data: { status: 'approved', venueId: dear, approvedAt: new Date() },
      });
      saving = matching.commitRound(commit);
      // Release the lock only once the other transaction has started its SELECT.
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline) {
        const waiting = await tx.$queryRaw`
          SELECT pid FROM pg_stat_activity WHERE pg_backend_pid() = ANY(pg_blocking_pids(pid))`;
        if (Array.isArray(waiting) && waiting.length) return;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      throw new Error('Matching did not wait for the group lock');
    });
    expect((await saving).report.placed).toBe(0);
    expect(await matching.getPoolEntry(fourth)).not.toBeNull();
  });

  it('order 2, before the approval event is handled: the approved ticket alone closes the group', async () => {
    const commit = await staleRound();
    // No MatchingTriggers: the group row is still `pending`, only the ticket is approved.
    expect(await meetings().approve(ticketId, dear)).toBe('approved');
    expect((await prisma.matchGroup.findUnique({ where: { groupId } }))!.status).toBe('pending');

    const saved = await matching.commitRound(commit);

    const group = (await prisma.matchGroup.findUnique({ where: { groupId } }))!;
    expect(group.memberIds).toHaveLength(3);
    expect(group.budgetCap).toBe(10);
    expect(saved.report.placed).toBe(0);
    expect(await matching.getPoolEntry(fourth)).not.toBeNull();
  });

  it('a +1 into a group whose ticket is still pending is kept, and approval invites the four', async () => {
    await matching.commitRound(await staleRound());
    await expect(meetings().approve(ticketId, dear)).rejects.toBeInstanceOf(ValidationError);
    expect(await meetings().approve(ticketId, cheap)).toBe('approved');
    expect(await invited()).toEqual([...memberIds, fourth].sort());
    expect(await matching.getPoolEntry(fourth)).toBeNull();
  });
});
