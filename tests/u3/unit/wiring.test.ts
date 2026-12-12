import { describe, expect, it } from 'vitest';
import { FakeLlm } from '@/lib/llm/fake';
import { PoolStatusProvider } from '@/modules/matching/status-provider';
import { registeredStatusProviders } from '@/modules/status/status-service';
import * as stubProfileRoute from '@/app/api/stub/profile/route';
import { buildServices } from '@/stubs/register';
import { completeProfile, uniqueEmail } from '../../u1/factories';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';
import { memoryMatchingWorld } from '../fakes/memory-matching-world';
import { FRIDAY } from '../factories';

function app() {
  const matching = memoryMatchingWorld();
  const services = buildServices(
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
  return { matching, services };
}

describe('start-up wiring (register.ts, U3 replaces the round stub)', () => {
  it('registers the pool StatusProvider next to the ticket provider', () => {
    const { services } = app();
    expect(registeredStatusProviders().some((p) => p instanceof PoolStatusProvider)).toBe(true);
    expect(registeredStatusProviders()).toContain(services.tickets);
  });

  it('a completed profile below the threshold is pooled and reads as waiting on S5', async () => {
    const { matching, services } = app();
    const me = await services.identity.signInParticipant({ name: 'Ana', email: uniqueEmail() });
    await services.identity.updateProfile({
      participantId: me.participantId,
      patch: completeProfile(),
      source: 'chat',
    });
    expect(await matching.store.getPoolEntry(me.participantId)).toMatchObject({
      status: 'waiting',
    });
    await matching.store.returnToPool([me.participantId], 'Madrid');
    expect(await services.status.getStatus(me.participantId)).toEqual({ state: 'waiting' });
  });

  it('gives the profile route that triggers rounds the 60 s round budget', () => {
    expect(stubProfileRoute.maxDuration).toBe(60);
  });
});
