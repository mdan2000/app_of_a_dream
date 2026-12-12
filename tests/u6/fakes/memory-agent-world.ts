import { MemoryWorld } from '../../u1/fakes/memory-world';
import type { AgentWorld } from '../suites/world';
import { MemoryAgentStore } from './memory-agent-store';

/** The U1 in-memory world (people) plus the U6 agent store. */
export function memoryAgentWorld(): AgentWorld & { world: MemoryWorld; store: MemoryAgentStore } {
  const world = new MemoryWorld();
  const store = new MemoryAgentStore();
  return {
    world,
    store,
    identityRepo: world,
    agentStore: store,
    addParticipant: (fields) => world.addParticipant(fields),
  };
}
