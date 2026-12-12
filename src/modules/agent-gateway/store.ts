/** U6 data access over agent_link and agent_outbox (C1: U6 writes only these two tables). */
import type { AgentType } from '@/contracts/identity';
import type { AgentLink, InvitationContent, LinkStatus, OutboxItem, ProfileField } from './types';

export interface NewLink {
  linkCode: string;
  participantId: string;
  agentType: AgentType;
  createdAt: Date;
  expiresAt: Date;
}

export interface LinkUpdate {
  status?: LinkStatus;
  missingFields?: ProfileField[];
  defaultedFields?: ProfileField[];
  expiresAt?: Date;
  connectedAt?: Date | null;
}

export interface AgentGatewayStore {
  /**
   * Expires every other non-expired link of the participant and saves the new one, together.
   * Returns null when the code is already taken (the caller generates another).
   */
  replaceLink(link: NewLink): Promise<AgentLink | null>;
  findLink(linkCode: string): Promise<AgentLink | null>;
  /**
   * The participant's current link: the one not expired (there is at most one), else the most
   * recently created one.
   */
  latestLink(participantId: string): Promise<AgentLink | null>;
  /**
   * Updates a link that has not expired. Null when it has (a newer code replaced it while the
   * agent's call was running): an expired code never comes back to life.
   */
  updateLink(linkCode: string, update: LinkUpdate): Promise<AgentLink | null>;
  /** Queues an invitation; the same invitation for the same link is queued once (C6 retries). */
  enqueue(linkCode: string, invitationId: string, content: InvitationContent): Promise<OutboxItem>;
  /** Queued items of the link, oldest first, marked delivered in the same step. */
  takeQueued(linkCode: string, at: Date): Promise<OutboxItem[]>;
}
