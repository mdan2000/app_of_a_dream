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
import { defaultsFor, missingFields, questionsFor, stillDefault } from './follow-ups';
import { ANSWER_YOURSELF_NOTE, CITY_ONLY_NOTE } from './instructions';
import { InvalidLinkCode, USED_CODE_MS, findUsableLink, issueLink } from './link-codes';
import type { AgentGatewayStore } from './store';
import {
  PROFILE_FIELDS,
  type AgentLink,
  type InvitationContent,
  type ProfileField,
  type ToolOutcome,
} from './types';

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

/** S4 reuses the person's code only while it has at least this long left (10 minutes). */
export const REUSE_MIN_LEFT_MS = 10 * 60_000;

export class AgentGatewayService {
  private readonly now: () => Date;

  constructor(private readonly deps: AgentGatewayDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  /**
   * C8 POST /api/agent-link: the person's code for this agent. Opening S4 again (a reload, a
   * second tab) gives back the code they may already have pasted, while it has at least
   * REUSE_MIN_LEFT_MS to run; otherwise, or when `renew` is asked, a new code replaces it.
   */
  async createLink(
    participantId: string,
    agentType: AgentType,
    options: { renew?: boolean } = {},
  ): Promise<AgentLink> {
    await this.deps.identity.getParticipant(participantId);
    const now = this.now();
    if (!options.renew) {
      const latest = await this.deps.store.latestLink(participantId);
      if (
        latest &&
        latest.agentType === agentType &&
        latest.status !== 'expired' &&
        latest.expiresAt.getTime() - now.getTime() >= REUSE_MIN_LEFT_MS
      ) {
        return latest;
      }
    }
    return issueLink(this.deps.store, { participantId, agentType, now });
  }

  /** C8 GET /api/agent-link: connected once an agent has shared a complete profile (FR3.4). */
  async linkStatus(participantId: string): Promise<'waiting' | 'connected'> {
    const link = await this.deps.store.latestLink(participantId);
    return link?.status === 'connected' && link.missingFields.length === 0
      ? 'connected'
      : 'waiting';
  }

  /**
   * The fields the platform estimated for the person and that still hold that estimate (S4/S5
   * "estimated" badge). A field the person or the agent has since changed is theirs again.
   */
  async estimatedFields(participantId: string): Promise<ProfileField[]> {
    const link = await this.deps.store.latestLink(participantId);
    if (!link || link.defaultedFields.length === 0) return [];
    const participant = await this.deps.identity.getParticipant(participantId);
    return link.defaultedFields.filter((field) => stillDefault(participant, field));
  }

  /** C7 introduce_person: never fills defaults, so the agent always gets one chance to answer. */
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

  /**
   * C7 answer_questions: the answers go through the same extraction. After this round every field
   * still missing except the city gets a default, so the profile completes (only the city may
   * still need the person).
   */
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
    // After the agent's answer round, the gaps (an "unknown" or empty answer included) get defaults.
    const defaults =
      input.kind === 'answers'
        ? defaultsFor(
            missingFields({
              ...(await this.deps.identity.getParticipant(link.participantId)),
              ...patch,
            }),
          )
        : {};
    // Always the link's own participant: nothing in the agent's text can pick another one.
    const after = await this.deps.identity.updateProfile({
      participantId: link.participantId,
      patch: { ...patch, ...defaults },
      source: 'agent',
      agentType: link.agentType,
    });
    const missing = missingFields(after);
    const now = this.now();
    const firstUse = link.connectedAt === null;
    const saved = await this.deps.store.updateLink(link.linkCode, {
      status: 'connected',
      missingFields: missing,
      defaultedFields: nextDefaulted(link.defaultedFields, patch, defaults),
      ...(firstUse ? { connectedAt: now, expiresAt: new Date(now.getTime() + USED_CODE_MS) } : {}),
    });
    // The person asked for a new code while this call was running: the old one stays expired.
    if (!saved) throw new InvalidLinkCode();
    if (missing.length === 0) return { status: 'complete', questions: [] };
    const cityOnly = input.kind === 'answers' && missing.every((field) => field === 'city');
    return {
      status: 'needs_more',
      questions: questionsFor(missing),
      note: cityOnly ? CITY_ONLY_NOTE : ANSWER_YOURSELF_NOTE,
    };
  }
}

/** Estimated fields after a call: a real value from the agent replaces an estimate. */
function nextDefaulted(
  before: readonly ProfileField[],
  patch: object,
  defaults: object,
): ProfileField[] {
  const estimated = new Set(before.filter((field) => !(field in patch)));
  for (const field of Object.keys(defaults)) estimated.add(field as ProfileField);
  return PROFILE_FIELDS.filter((field) => estimated.has(field));
}
