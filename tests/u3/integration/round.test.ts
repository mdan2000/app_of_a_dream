import { describe } from 'vitest';
import { roundBehaviour } from '../suites/round-suite';
import { prismaMatchingWorld } from './prisma-world';

describe('Round service on real Postgres (FR6, US4.1-US4.4)', () => {
  roundBehaviour(() => prismaMatchingWorld());
});
