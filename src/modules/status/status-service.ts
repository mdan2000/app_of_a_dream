import type { IdentityPort } from '@/contracts/identity';
import { STATUS_PRECEDENCE, type Status, type StatusProvider } from '@/contracts/status';
import { log } from '@/lib/log';

export interface StatusServiceDeps {
  identity: Pick<IdentityPort, 'getParticipant'>;
  /** The providers registered at start-up (U3 waiting/not_this_round, U4 invited/cancelled). */
  providers: () => readonly StatusProvider[];
}

/**
 * `/api/me/status` merge (W4, U1-owned). City Other -> out_of_area without asking providers;
 * otherwise the highest-precedence provider answer wins; no answer -> waiting.
 */
export class StatusService {
  constructor(private readonly deps: StatusServiceDeps) {}

  async getStatus(participantId: string): Promise<Status> {
    const participant = await this.deps.identity.getParticipant(participantId);
    if (participant.city === 'Other') return { state: 'out_of_area' };

    const answers = await Promise.allSettled(
      this.deps.providers().map((provider) => provider.getStatus(participantId)),
    );
    const statuses: Status[] = [];
    for (const answer of answers) {
      if (answer.status === 'fulfilled') {
        if (answer.value) statuses.push(answer.value);
      } else {
        log.error('status.provider_failed', { participantId, detail: { error: answer.reason } });
      }
    }
    for (const state of STATUS_PRECEDENCE) {
      const winner = statuses.find((s) => s.state === state);
      if (winner) return winner;
    }
    return { state: 'waiting' };
  }
}

const registered: StatusProvider[] = [];

export function registerStatusProvider(provider: StatusProvider): void {
  if (!registered.includes(provider)) registered.push(provider);
}

export function registeredStatusProviders(): readonly StatusProvider[] {
  return registered;
}

export function clearStatusProviders(): void {
  registered.length = 0;
}
