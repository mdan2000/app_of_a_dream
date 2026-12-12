import { describe } from 'vitest';
import { memoryMatchingWorld } from '../fakes/memory-matching-world';
import { statusBehaviour } from '../suites/status-suite';

describe('Pool status provider on the in-memory stores (S5)', () => {
  statusBehaviour(() => memoryMatchingWorld());
});
