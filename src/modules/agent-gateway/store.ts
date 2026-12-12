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
  /** The participant's most recently created link, any status. */
  latestLink(participantId: string): Promise<AgentLink | null>;
  updateLink(linkCode: string, update: LinkUpdate): Promise<AgentLink>;
  /** Queues an invitation; the same invitation for the same link is queued once (C6 retries). */
  enqueue(linkCode: string, invitationId: string, content: InvitationContent): Promise<OutboxItem>;
  /** Queued items of the link, oldest first, marked delivered in the same step. */
  takeQueued(linkCode: string, at: Date): Promise<OutboxItem[]>;
}
