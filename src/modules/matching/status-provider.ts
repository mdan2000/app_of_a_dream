/** U3 StatusProvider (W4): `waiting` / `not_this_round` from pool_entry; null outside the pool. */
import type { Status, StatusProvider } from '@/contracts/status';
import type { MatchingStore } from './store';

export class PoolStatusProvider implements StatusProvider {
  constructor(private readonly deps: { store: Pick<MatchingStore, 'getPoolEntry'> }) {}

  async getStatus(participantId: string): Promise<Status | null> {
    const entry = await this.deps.store.getPoolEntry(participantId);
    return entry ? { state: entry.status } : null;
  }
}
