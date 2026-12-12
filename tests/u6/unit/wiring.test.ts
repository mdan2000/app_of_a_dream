import { describe, expect, it } from 'vitest';
import { FakeLlm } from '@/lib/llm/fake';
import { AgentGatewayService } from '@/modules/agent-gateway/service';
import { buildServices } from '@/stubs/register';
import { uniqueEmail } from '../../u1/factories';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { extractionReply, fullExtraction } from '../factories';
import { MemoryAgentStore } from '../fakes/memory-agent-store';

describe('start-up wiring (register.ts, U6 adds the agent gateway)', () => {
  it('builds the gateway, and an agent-completed profile enters the U3 pool', async () => {
    const matching = memoryMatchingWorld();
    const services = buildServices({
      identityRepo: matching.world,
      matchingStore: matching.store,
      venueLookup: matching.venues,
      ticketStore: matching.world,
      agentStore: new MemoryAgentStore(),
      llm: new FakeLlm(() => extractionReply(fullExtraction({ city: 'Madrid' }))),
      pingDb: async () => true,
    });
    expect(services.agentGateway).toBeInstanceOf(AgentGatewayService);

    const marta = await services.identity.signInParticipant({
      name: 'Marta',
      email: uniqueEmail(),
    });
    const { linkCode } = await services.agentGateway.createLink(marta.participantId, 'muse');
    await services.agentGateway.introduce({ linkCode, description: 'Marta from Madrid...' });

    expect(await matching.store.getPoolEntry(marta.participantId)).toMatchObject({
      city: 'Madrid',
      status: 'waiting',
    });
  });
});
