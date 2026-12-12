import { describe } from 'vitest';
import { statusBehaviour } from '../suites/status-suite';
import { prismaMatchingWorld } from './prisma-world';

describe('Pool status provider on real Postgres (S5)', () => {
  statusBehaviour(() => prismaMatchingWorld());
});
