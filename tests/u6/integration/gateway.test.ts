import { describe } from 'vitest';
import { gatewayBehaviour } from '../suites/gateway-suite';
import { prismaAgentWorld } from './prisma-world';

describe('Gateway service on real Postgres (FR3, FR8.3, NFR6)', () => {
  gatewayBehaviour(() => prismaAgentWorld());
});
