/** U6 Agent gateway (Muse / Dots) types: agent_link and agent_outbox rows (C1, C6, C7). */
import type { AgentType } from '@/contracts/identity';

export type LinkStatus = 'waiting' | 'connected' | 'expired';
export type OutboxStatus = 'queued' | 'delivered';

/** The six FR2.2 profile fields an agent can fill (the parts BR1.8 needs for "complete"). */
export const PROFILE_FIELDS = [
  'interestsGoals',
  'comfortLevel',
  'preferredGroupSize',
  'freeSlots',
  'budgetMax',
  'city',
] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

export interface AgentLink {
  /** 8 characters, stored without the dash (shown as ABCD-EFGH). */
  linkCode: string;
  participantId: string;
  agentType: AgentType;
  /** waiting until first use; connected once an agent used it; expired when replaced. */
  status: LinkStatus;
  /** Follow-up questions still open between tool calls (the MCP route is stateless). */
  missingFields: ProfileField[];
  /** Fields the platform filled with a default after the agent's answer round (shown as estimated). */
  defaultedFields: ProfileField[];
  createdAt: Date;
  expiresAt: Date;
  /** First successful use by the agent. */
  connectedAt: Date | null;
}

/** C7 get_updates invitation shape. */
export interface InvitationContent {
  dateTime: string;
  venueName: string;
  address: string;
  hostName: string;
  /** The place link (venue's own, or a map search); additive, my-meetings plan step 2. */
  mapUrl?: string;
}

export interface OutboxItem {
  outboxId: string;
  linkCode: string;
  invitationId: string;
  content: InvitationContent;
  status: OutboxStatus;
  createdAt: Date;
  deliveredAt: Date | null;
}

export type ToolStatus = 'complete' | 'needs_more';

/** C7 introduce_person / answer_questions output. */
export interface ToolOutcome {
  status: ToolStatus;
  questions: string[];
  /** needs_more only: tells the agent to answer these itself (or that the city may need the person). */
  note?: string;
}
