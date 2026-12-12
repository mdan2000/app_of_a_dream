/**
 * U6 gateway service: the logic behind the C7 MCP tools, C8 /api/agent-link and C6.
 * The link code decides whose profile an agent may write: every write goes to that one
 * participant through Identity (`updateProfile(source: "agent")`, C2), so BR1.8 publishes
 * profile.completed and U3's round runs as usual. Nothing is saved when extraction fails.
 */
import type { AgentType, IdentityPort } from '@/contracts/identity';
import type { LlmPort } from '@/contracts/llm';
import { ValidationError } from '@/lib/errors';
import { agentInvitationContentSchema } from '@/lib/schemas';
import { extractProfile, type ExtractionInput } from './extract';
import { missingFields, questionsFor } from './follow-ups';
import { USED_CODE_MS, findUsableLink, issueLink } from './link-codes';
import type { AgentGatewayStore } from './store';
import type { AgentLink, InvitationContent, ToolOutcome } from './types';

export interface AgentGatewayDeps {
  store: AgentGatewayStore;
  identity: Pick<IdentityPort, 'getParticipant' | 'updateProfile'>;
  llm: LlmPort;
  now?: () => Date;
}

export interface CallContext {
  requestId?: string;
}

export type QueueResult = 'queued' | 'no_connected_agent';

export class AgentGatewayService {
  private readonly now: () => Date;

  constructor(private readonly deps: AgentGatewayDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  /** C8 POST /api/agent-link: a new one-time code for this participant (the old one expires). */
  async createLink(participantId: string, agentType: AgentType): Promise<AgentLink> {
    await this.deps.identity.getParticipant(participantId);
    return issueLink(this.deps.store, { participantId, agentType, now: this.now() });
  }

  /** C8 GET /api/agent-link: connected once an agent has shared a complete profile (FR3.4). */
  async linkStatus(participantId: string): Promise<'waiting' | 'connected'> {
    const link = await this.deps.store.latestLink(participantId);
    return link?.status === 'connected' && link.missingFields.length === 0
      ? 'connected'
      : 'waiting';
  }

  /** C7 introduce_person. */
  introduce(
    input: { linkCode: string; description: string },
    ctx: CallContext = {},
  ): Promise<ToolOutcome> {
    return this.extractAndSave(
      input.linkCode,
      { kind: 'description', text: input.description },
      ctx,
    );
  }

  /** C7 answer_questions: the answers go through the same extraction. */
  answer(
    input: { linkCode: string; answers: Array<{ question: string; answer: string }> },
    ctx: CallContext = {},
  ): Promise<ToolOutcome> {
    return this.extractAndSave(input.linkCode, { kind: 'answers', answers: input.answers }, ctx);
  }

  /** C7 get_updates: queued invitations for the agent, each delivered once. */
  async getUpdates(input: { linkCode: string }): Promise<{ invitations: InvitationContent[] }> {
    const now = this.now();
    const link = await findUsableLink(this.deps.store, input.linkCode, now);
    const items = await this.deps.store.takeQueued(link.linkCode, now);
    return { invitations: items.map((item) => item.content) };
  }

  /**
   * C6: queue for the participant's connected agent (202), or no_connected_agent (404).
   * The content is checked once there is an agent to give it to (ValidationError -> 400).
   */
  async queueInvitation(input: {
    participantId: string;
    invitationId: string;
    content: unknown;
  }): Promise<QueueResult> {
    const link = await this.deps.store.latestLink(input.participantId);
    if (!link || link.status !== 'connected' || this.now().getTime() >= link.expiresAt.getTime()) {
      return 'no_connected_agent';
    }
    const content = agentInvitationContentSchema.safeParse(input.content);
    if (!content.success) {
      const issue = content.error.issues[0];
      throw new ValidationError(
        ['content', ...(issue?.path.map(String) ?? [])].join('.'),
        issue?.message ?? 'Invalid invitation content',
      );
    }
    const item: InvitationContent = content.data;
    await this.deps.store.enqueue(link.linkCode, input.invitationId, item);
    return 'queued';
  }

  private async extractAndSave(
    rawCode: string,
    input: ExtractionInput,
    ctx: CallContext,
  ): Promise<ToolOutcome> {
    const link = await findUsableLink(this.deps.store, rawCode, this.now());
    // Throws ExtractionUnavailable before anything is written.
    const patch = await extractProfile(this.deps.llm, input, ctx);
    // Always the link's own participant: nothing in the agent's text can pick another one.
    const after = await this.deps.identity.updateProfile({
      participantId: link.participantId,
      patch,
      source: 'agent',
      agentType: link.agentType,
    });
    const missing = missingFields(after);
    const now = this.now();
    const firstUse = link.connectedAt === null;
    await this.deps.store.updateLink(link.linkCode, {
      status: 'connected',
      missingFields: missing,
      ...(firstUse ? { connectedAt: now, expiresAt: new Date(now.getTime() + USED_CODE_MS) } : {}),
    });
    return {
      status: missing.length === 0 ? 'complete' : 'needs_more',
      questions: questionsFor(missing),
    };
  }
}
