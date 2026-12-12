/**
 * U3 + U4 through the real wiring (buildServices): profile.completed -> round -> group.formed ->
 * ticket -> approve -> invitations -> answers -> member.released / meeting.cancelled -> pool.
 * This is the B6 route: approve, S5 "invited", S6, respond, status / cancellation.
 */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { FakeLlm } from '@/lib/llm/fake';
import { buildServices, useServices, type AppServices } from '@/stubs/register';
import { completeProfile, uniqueEmail } from '../../u1/factories';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { FRIDAY, simulatedPerson } from '../../u3/factories';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';

let app: AppServices;
let matching: ReturnType<typeof memoryMatchingWorld>;

beforeEach(async () => {
  matching = memoryMatchingWorld();
  app = buildServices(
    {
      identityRepo: matching.world,
      matchingStore: matching.store,
      venueLookup: matching.venues,
      ticketStore: matching.world,
      agentStore: new MemoryAgentStore(),
      llm: new FakeLlm(),
      pingDb: async () => true,
    },
    () => FRIDAY,
  );
  useServices(app);
  await matching.addVenue({
    city: 'Madrid',
    name: 'Biblioteca Café',
    address: 'Calle de Atocha 10',
    hostName: 'Lucía',
    pricePerPerson: 0,
  });
});
afterEach(() => useServices(null));

/** Five seeded people plus one who completes the profile now, which fills the city's round. */
async function formAGroupOfSix() {
  for (let i = 0; i < 5; i += 1) {
    await matching.addParticipant(simulatedPerson(`S${i}`, uniqueEmail('seed')));
  }
  const me = await app.identity.signInParticipant({ name: 'Rafael', email: uniqueEmail() });
  await app.identity.updateProfile({
    participantId: me.participantId,
    patch: completeProfile({ budgetMax: 15 }),
    source: 'chat',
  });
  return me;
}

it('a formed group becomes one pending ticket and approving it invites every member', async () => {
  const me = await formAGroupOfSix();
  const pending = await app.tickets.listPending();
  expect(pending).toHaveLength(1);
  expect(pending[0]).toMatchObject({ city: 'Madrid', memberCount: 6 });
  expect(pending[0]!.venues.map((v) => v.name)).toEqual(['Biblioteca Café']);

  const started = Date.now();
  expect(await app.tickets.approve(pending[0]!.ticketId, pending[0]!.venues[0]!.venueId)).toBe(
    'approved',
  );
  expect(Date.now() - started).toBeLessThan(5_000);
  expect(matching.world.invitations).toHaveLength(6);
  expect((await matching.listGroups())[0]!.status).toBe('approved');
  expect((await app.status.getStatus(me.participantId)).state).toBe('invited');
});

it('a decline sends that person back to the pool while the group still meets', async () => {
  const me = await formAGroupOfSix();
  const [ticket] = await app.tickets.listPending();
  await app.tickets.approve(ticket!.ticketId, ticket!.venues[0]!.venueId);
  const mine = matching.world.invitations.find((i) => i.participantId === me.participantId)!;

  const result = await app.tickets.respond(mine.invitationId, me.participantId, 'no');
  expect(result).toMatchObject({ outcome: 'left', meetingCancelled: false });

  expect(await matching.store.getPoolEntry(me.participantId)).toMatchObject({ city: 'Madrid' });
  expect((await app.status.getStatus(me.participantId)).state).toBe('waiting');
  const [group] = await matching.listGroups();
  expect(group!.memberIds).not.toContain(me.participantId);
  expect(group!.memberIds).toHaveLength(5);
  const [approved] = await app.tickets.listApproved();
  expect(approved!.attendance).toEqual({ accepted: 0, declined: 1, noAnswer: 5 });
});

it('declines below 3 cancel the meeting and everyone goes back to the pool and hears about it', async () => {
  await formAGroupOfSix();
  const [ticket] = await app.tickets.listPending();
  await app.tickets.approve(ticket!.ticketId, ticket!.venues[0]!.venueId);
  const invitations = matching.world.invitations;

  for (const invitation of invitations.slice(0, 3)) {
    await app.tickets.respond(invitation.invitationId, invitation.participantId, 'no');
  }
  expect((await matching.listGroups())[0]!.status).toBe('approved');
  const last = invitations[3]!;
  expect(await app.tickets.respond(last.invitationId, last.participantId, 'no')).toMatchObject({
    meetingCancelled: true,
  });

  expect((await matching.listGroups())[0]!.status).toBe('cancelled');
  for (const invitation of invitations) {
    expect(await matching.store.getPoolEntry(invitation.participantId)).not.toBeNull();
  }
  // The two who never answered are told the meeting was cancelled; the decliners just wait.
  expect((await app.status.getStatus(invitations[4]!.participantId)).state).toBe('cancelled');
  expect((await app.status.getStatus(invitations[0]!.participantId)).state).toBe('waiting');
  expect(await app.tickets.listApproved()).toEqual([]);
});
