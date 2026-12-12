import { describe } from 'vitest';
import { memoryAgentWorld } from '../fakes/memory-agent-world';
import { gatewayBehaviour } from '../suites/gateway-suite';

describe('Gateway service on the in-memory stores (FR3, FR8.3, NFR6)', () => {
  gatewayBehaviour(() => memoryAgentWorld());
});
