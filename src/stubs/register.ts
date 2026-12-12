/**
 * Start-up wiring: builds the services, subscribes event handlers and registers status
 * providers. To replace a skeleton stub, a later unit edits only its own lines here:
 *   - U3 Matching: done — round service, triggers (C3 handlers) and the pool StatusProvider.
 *   - U4 Meetings: done — tickets, approve, invitations, responses and the invited/cancelled status.
 *   - U2 ProfileAgent: replaces the S3 stub page; no wiring here.
 *   - U6 Agent gateway: done — Muse/Dots link codes, extraction and the agent outbox (C6, C7).
 *   - U7 Notifications: done — invitation copies by email (Brevo) and agent (C6), delivery log (C5).
 */
import type { LlmPort } from '@/contracts/llm';
import type { NotificationsPort } from '@/contracts/notifications';
import type { VenueLookup } from '@/contracts/venues';
import { type RunInBackground, runAfterResponse } from '@/lib/background';
import { prisma, withDb } from '@/lib/db';
import { resetBus, subscribe } from '@/lib/events';
import { getLlm } from '@/lib/llm/port';
import { PrismaAgentStore } from '@/modules/agent-gateway/prisma-store';
import { AgentGatewayService } from '@/modules/agent-gateway/service';
import type { AgentGatewayStore } from '@/modules/agent-gateway/store';
import { PrismaIdentityRepository, type IdentityRepository } from '@/modules/identity/repository';
import { IdentityService } from '@/modules/identity/service';
import { demoMode } from '@/modules/demo/config';
import { loggingNotifications } from '@/modules/meetings/notifications-fake';
import { PrismaMeetingsStore } from '@/modules/meetings/prisma-store';
import { MeetingsService } from '@/modules/meetings/service';
import type { MeetingsStore } from '@/modules/meetings/types';
import { PrismaVenueLookup } from '@/modules/meetings/venues';
import { notificationsConfig } from '@/modules/notifications/config';
import { PrismaDeliveryStore } from '@/modules/notifications/prisma-store';
import { NotificationsService } from '@/modules/notifications/service';
import type { DeliveryStore } from '@/modules/notifications/types';
import { ClaudeGrouper } from '@/modules/matching/claude-grouper';
import { matchingConfig } from '@/modules/matching/config';
import { PrismaMatchingStore } from '@/modules/matching/prisma-store';
import { RoundService } from '@/modules/matching/round-service';
import { PoolStatusProvider } from '@/modules/matching/status-provider';
import type { MatchingStore } from '@/modules/matching/store';
import { MatchingTriggers } from '@/modules/matching/triggers';
import {
  StatusService,
  clearStatusProviders,
  registerStatusProvider,
  registeredStatusProviders,
} from '@/modules/status/status-service';

export interface AppStores {
  identityRepo: IdentityRepository;
  matchingStore: MatchingStore;
  /** C4 (U4). */
  venueLookup: VenueLookup;
  /** U4 meetings: tickets, invitations and responses. */
  ticketStore: MeetingsStore;
  /** C5 override (tests). Otherwise U7 over `deliveryStore`, or the logging fake without one. */
  notifications?: NotificationsPort;
  /** U7: delivery_record. */
  deliveryStore?: DeliveryStore;
  /** U6: agent_link and agent_outbox. */
  agentStore: AgentGatewayStore;
  /** Claude for grouping and agent extraction; defaults to the app's LlmPort (FakeLlm when LLM_MODE=fake). */
  llm?: LlmPort;
  /** Where slow follow-up work (automatic matching rounds) runs; inline when not set. */
  runInBackground?: RunInBackground;
  /** Health check: resolves true when the database answers. */
  pingDb: () => Promise<boolean>;
}

export interface AppServices {
  identity: IdentityService;
  status: StatusService;
  matching: RoundService;
  tickets: MeetingsService;
  agentGateway: AgentGatewayService;
  pingDb: () => Promise<boolean>;
}

export function buildServices(stores: AppStores, now?: () => Date): AppServices {
  resetBus();
  clearStatusProviders();

  let status: StatusService | null = null;
  const identity = new IdentityService({
    repo: stores.identityRepo,
    now,
    status: { getStatus: (participantId) => status!.getStatus(participantId) },
  });
  status = new StatusService({ identity, providers: registeredStatusProviders });

  // U3 Matching: automatic per-city rounds, C3 handlers and the waiting / not_this_round status.
  const config = matchingConfig();
  const llm: LlmPort = stores.llm ?? { complete: (request) => getLlm().complete(request) };
  const matching = new RoundService({
    store: stores.matchingStore,
    identity,
    venues: stores.venueLookup,
    grouper: new ClaudeGrouper({ llm }),
    config,
    now,
    runInBackground: stores.runInBackground,
  });
  new MatchingTriggers({
    store: stores.matchingStore,
    rounds: matching,
    config,
    runInBackground: stores.runInBackground,
    now,
  }).subscribeAll();
  registerStatusProvider(new PoolStatusProvider({ store: stores.matchingStore }));

  // U7 Notifications: email and agent copies of each invitation (C5), logged in delivery_record.
  const notifications =
    stores.notifications ??
    // Demo mode: DEGE sends its own emails (src/modules/demo), so U7 only logs.
    (stores.deliveryStore && !demoMode()
      ? new NotificationsService({
          store: stores.deliveryStore,
          identity,
          ...notificationsConfig(),
        })
      : loggingNotifications);

  // U4 Meetings: tickets, approve, invitations, responses and the invited/cancelled status.
  const tickets = new MeetingsService({
    store: stores.ticketStore,
    identity,
    notifications,
    now,
    history: stores.matchingStore,
  });
  subscribe('group.formed', (payload) => tickets.handleGroupFormed(payload));
  registerStatusProvider(tickets);

  // U6 Agent gateway: Muse/Dots profiles go through Identity (profile.completed as usual).
  const agentGateway = new AgentGatewayService({ store: stores.agentStore, identity, llm, now });

  return { identity, status, matching, tickets, agentGateway, pingDb: stores.pingDb };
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
    matchingStore: new PrismaMatchingStore(prisma),
    venueLookup: new PrismaVenueLookup(prisma),
    ticketStore: new PrismaMeetingsStore(prisma),
    agentStore: new PrismaAgentStore(prisma),
    deliveryStore: new PrismaDeliveryStore(prisma),
    pingDb: pingPrisma,
    runInBackground: runAfterResponse,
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
