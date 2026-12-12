/**
 * S5 statuses from the pool (C8 /api/me/status, W4): waiting / not_this_round, or no answer.
 * Shared by the in-memory unit run and the real-Postgres integration run.
 */
import { beforeEach, expect, it } from 'vitest';
import { resetBus } from '@/lib/events';
import { IdentityService } from '@/modules/identity/service';
import { PoolStatusProvider } from '@/modules/matching/status-provider';
import { StatusService } from '@/modules/status/status-service';
import { uniqueEmail } from '../../u1/factories';
import { simulatedPerson } from '../factories';
import type { MatchingWorld } from './world';

export function statusBehaviour(makeWorld: () => MatchingWorld | Promise<MatchingWorld>): void {
  let world: MatchingWorld;
  let provider: PoolStatusProvider;

  beforeEach(async () => {
    resetBus();
    world = await makeWorld();
    provider = new PoolStatusProvider({ store: world.store });
  });

  const someone = () => world.addParticipant(simulatedPerson('Ana', uniqueEmail('status')));

  it('says nothing for a person who is not in the pool', async () => {
    const p = await someone();
    expect(await provider.getStatus(p.participantId)).toBeNull();
  });

  it('answers waiting for a pooled person', async () => {
    const p = await someone();
    await world.store.addToPool([p.participantId], 'Madrid');
    expect(await provider.getStatus(p.participantId)).toEqual({ state: 'waiting' });
  });

  it('answers not_this_round once the +1 fallback found no group', async () => {
    const p = await someone();
    const roundId = await world.store.startRound({
      city: 'Madrid',
      trigger: 'manual',
      now: new Date(),
      staleBefore: new Date(0),
    });
    await world.store.commitRound({
      roundId: roundId!,
      city: 'Madrid',
      newGroups: [],
      plusOnes: [],
      placedIds: [],
      missed: [
        {
          participantId: p.participantId,
          city: 'Madrid',
          roundsMissed: 3,
          status: 'not_this_round',
        },
      ],
      report: {
        eligible: 1,
        placed: 0,
        notPlaced: [],
        usedFallback: true,
        batches: 1,
        fallbackBatches: 1,
      },
    });
    expect(await provider.getStatus(p.participantId)).toEqual({ state: 'not_this_round' });
  });

  it('wins over "waiting" in the merged S5 status (W4 precedence)', async () => {
    const p = await someone();
    await world.store.returnToPool([p.participantId], 'Madrid');
    const identity = new IdentityService({
      repo: world.identityRepo,
      status: { getStatus: async () => ({ state: 'waiting' }) },
    });
    const status = new StatusService({
      identity,
      providers: () => [provider, { getStatus: async () => ({ state: 'waiting' }) }],
    });
    expect(await status.getStatus(p.participantId)).toEqual({ state: 'waiting' });
    const roundId = await world.store.startRound({
      city: 'Madrid',
      trigger: 'manual',
      now: new Date(),
      staleBefore: new Date(0),
    });
    await world.store.commitRound({
      roundId: roundId!,
      city: 'Madrid',
      newGroups: [],
      plusOnes: [],
      placedIds: [],
      missed: [
        {
          participantId: p.participantId,
          city: 'Madrid',
          roundsMissed: 3,
          status: 'not_this_round',
        },
      ],
      report: {
        eligible: 1,
        placed: 0,
        notPlaced: [],
        usedFallback: false,
        batches: 0,
        fallbackBatches: 0,
      },
    });
    expect(await status.getStatus(p.participantId)).toEqual({ state: 'not_this_round' });
  });
}
