import { describe } from 'vitest';
import { memoryMatchingWorld } from '../fakes/memory-matching-world';
import { triggersBehaviour } from '../suites/triggers-suite';

describe('Matching triggers and C3 handlers on the in-memory stores', () => {
  triggersBehaviour(() => memoryMatchingWorld());
});
