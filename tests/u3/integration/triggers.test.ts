import { describe } from 'vitest';
import { triggersBehaviour } from '../suites/triggers-suite';
import { prismaMatchingWorld } from './prisma-world';

describe('Matching triggers and C3 handlers on real Postgres', () => {
  triggersBehaviour(() => prismaMatchingWorld());
});
