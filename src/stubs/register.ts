/**
 * Start-up wiring: builds the services, subscribes event handlers and registers status
 * providers. To replace a skeleton stub, a later unit edits only its own lines here:
 *   - U3 Matching: replace RoundStub (profile.completed) and register its StatusProvider.
 *   - U4 Meetings: replace TicketStub (group.formed, approve, invitations, StatusProvider).
 *   - U2 ProfileAgent: replaces the S3 stub page; no wiring here.
 */
import { prisma, withDb } from '@/lib/db';
import { resetBus, subscribe } from '@/lib/events';
import { PrismaIdentityRepository, type IdentityRepository } from '@/modules/identity/repository';
import { IdentityService } from '@/modules/identity/service';
import {
  StatusService,
  clearStatusProviders,
  registerStatusProvider,
  registeredStatusProviders,
} from '@/modules/status/status-service';
import { PrismaRoundStubStore, RoundStub, type RoundStubStore } from './round-stub';
import { PrismaTicketStubStore, TicketStub, type TicketStubStore } from './ticket-stub';

export interface AppStores {
  identityRepo: IdentityRepository;
  roundStore: RoundStubStore;
  ticketStore: TicketStubStore;
  /** Health check: resolves true when the database answers. */
  pingDb: () => Promise<boolean>;
}

export interface AppServices {
  identity: IdentityService;
  status: StatusService;
  tickets: TicketStub;
  pingDb: () => Promise<boolean>;
}

export function buildServices(stores: AppStores, now?: () => Date): AppServices {
  resetBus();
  clearStatusProviders();

  let status: StatusService | null = null;
  const identity = new IdentityService({
    repo: stores.identityRepo,
    status: { getStatus: (participantId) => status!.getStatus(participantId) },
  });
  status = new StatusService({ identity, providers: registeredStatusProviders });

  // U3 stub: naive single-city round.
  const round = new RoundStub({ store: stores.roundStore, identity, now });
  subscribe('profile.completed', (payload, ctx) => round.handleProfileCompleted(payload, ctx));

  // U4 stub: tickets, approve, invitations, `invited` status.
  const tickets = new TicketStub({ store: stores.ticketStore });
  subscribe('group.formed', (payload) => tickets.handleGroupFormed(payload));
  registerStatusProvider(tickets);

  return { identity, status, tickets, pingDb: stores.pingDb };
}

const HEALTH_TIMEOUT_MS = 2_000;

async function pingPrisma(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), HEALTH_TIMEOUT_MS);
    });
    const query = withDb(() => prisma.$queryRaw`SELECT 1`).then(() => true);
    return await Promise.race([query, timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function prismaStores(): AppStores {
  return {
    identityRepo: new PrismaIdentityRepository(prisma),
    roundStore: new PrismaRoundStubStore(prisma),
    ticketStore: new PrismaTicketStubStore(prisma),
    pingDb: pingPrisma,
  };
}

let current: AppServices | null = null;

/** The process-wide services, built and wired on first use. */
export function services(): AppServices {
  current ??= buildServices(prismaStores());
  return current;
}

/** Tests: swap in services built over other stores (or null to rebuild from Prisma). */
export function useServices(next: AppServices | null): void {
  current = next;
}
