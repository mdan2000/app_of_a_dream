import { describe } from 'vitest';
import { MemoryDeliveryStore } from '../fakes/memory-delivery-store';
import { deliveryStoreBehaviour } from '../suites/delivery-store-suite';

let n = 0;

describe('DeliveryStore (in-memory fake)', () => {
  deliveryStoreBehaviour(() => ({
    store: new MemoryDeliveryStore(),
    addInvitation: async () => `inv-${(n += 1)}`,
  }));
});
