import type { Participant } from '@/contracts/identity';
import type { IdentityRepository } from '@/modules/identity/repository';
import type { AgentGatewayStore } from '@/modules/agent-gateway/store';

/** What the U6 shared suites need, on the in-memory fakes or on real Postgres. */
export interface AgentWorld {
  identityRepo: IdentityRepository;
  agentStore: AgentGatewayStore;
  addParticipant(
    fields: Partial<Participant> & { name: string; email: string },
  ): Promise<Participant>;
}
