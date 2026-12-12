import { describe } from 'vitest';
import { memoryMatchingWorld } from '../fakes/memory-matching-world';
import { roundBehaviour } from '../suites/round-suite';

describe('Round service on the in-memory stores (FR6, US4.1-US4.4)', () => {
  roundBehaviour(() => memoryMatchingWorld());
});
