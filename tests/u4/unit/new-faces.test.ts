/** Fairness plan step 6: the S7 pending ticket says how many pairs in the group never met. */
import { beforeEach, describe, expect, it } from 'vitest';
import { resetBus } from '@/lib/events';
import { MeetingsService } from '@/modules/meetings/service';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';

let m: ReturnType<typeof memoryMatchingWorld>;
let service: MeetingsService;
let venueId: string;

function build(withHistory: boolean) {
  return new MeetingsService({
    store: m.world,
    identity: { getParticipant: async (id) => m.world.participants.get(id)! },
    notifications: { deliverInvitation: async () => ({ status: 'sent' }) },
    history: withHistory ? m.store : undefined,
    now: () => new Date('2026-12-11T10:00:00Z'),
  });
}

async function people(n: number) {
  const out: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const p = await m.addParticipant({
      name: `N${m.world.participants.size}`,
      email: `n${m.world.participants.size}@example.com`,
      city: 'Madrid',
    });
    out.push(p.participantId);
  }
  return out;
}

async function pendingGroup(memberIds: string[]) {
  const groupId = `g${m.world.groups.length + 1}`;
  m.world.groups.push({
    groupId,
    city: 'Madrid',
    memberIds,
    sharedSlot: 'weekday-evening',
    slotDateTime: '2026-12-15T18:30:00.000Z',
    budgetCap: 10,
    reason: 'You share evenings',
    status: 'pending',
    roundId: null,
    createdAt: new Date(),
  });
  await m.world.createTicketIfAbsent(groupId);
  return groupId;
}

const pendingOf = async (groupId: string) =>
  (await service.listPending()).find((t) => t.groupId === groupId)!;

beforeEach(async () => {
  resetBus();
  m = memoryMatchingWorld();
  service = build(true);
  venueId = (
    await m.addVenue({
      city: 'Madrid',
      name: 'Biblioteca',
      address: 'Atocha 10',
      hostName: 'Lucía',
      pricePerPerson: 0,
    })
  ).venueId;
});

describe('S7 "New faces" on pending tickets (fairness plan step 6)', () => {
  it('counts the pairs that never met in an approved meeting where neither declined', async () => {
    const [a, b, c, d, e] = (await people(5)) as [string, string, string, string, string];
    const earlier = await pendingGroup([a, b, c, e]);
    await service.approve((await pendingOf(earlier)).ticketId, venueId);
    const declined = m.world.invitations.find((i) => i.participantId === c)!;
    expect((await service.respond(declined.invitationId, c, 'no')).outcome).toBe('left');

    const now = await pendingGroup([a, b, c, d]);
    // Six pairs; only a-b met (c declined that meeting, d was not in it).
    expect((await pendingOf(now)).newFaces).toEqual({ newPairs: 5, pairs: 6 });
  });

  it('a group of people who never met is all new', async () => {
    const fresh = await pendingGroup(await people(3));
    expect((await pendingOf(fresh)).newFaces).toEqual({ newPairs: 3, pairs: 3 });
  });

  it('is left out when no meeting history is wired in', async () => {
    service = build(false);
    const fresh = await pendingGroup(await people(3));
    expect((await pendingOf(fresh)).newFaces).toBeUndefined();
  });
});
