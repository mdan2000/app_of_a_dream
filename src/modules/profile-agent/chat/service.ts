import {
  MODELS,
  LlmInvalidOutput,
  LlmTimeout,
  LlmUnavailable,
  type LlmPort,
} from '@/contracts/llm';
import type { IdentityPort } from '@/contracts/identity';
import { ValidationError } from '@/lib/errors';
import { isProfileComplete, profileProgress } from '@/modules/identity/rules';
import { TURN_JSON_SCHEMA, toProfilePatch, turnSchema } from './extraction';
import { buildSystemPrompt, buildUserMessage } from './prompt';
import { PHRASES, type ChatLang } from './phrases';

export const CHAT_TIMEOUT_MS = 20_000;
export const TEXT_MAX = 2000;

/** The model failed, timed out or returned unusable output. Nothing was saved this turn. */
export class ChatModelError extends Error {
  constructor(
    readonly kind: 'timeout' | 'invalid' | 'unavailable',
    options?: { cause?: unknown },
  ) {
    super(`Chat model ${kind}`, options);
    this.name = 'ChatModelError';
  }
}

export interface ChatReply {
  reply: string;
  progress: { done: number; of: 5 };
  complete: boolean;
  outOfArea: boolean;
}

export interface ChatServiceDeps {
  identity: Pick<IdentityPort, 'getParticipant' | 'updateProfile'>;
  llm: LlmPort;
  timeoutMs?: number;
}

export class ChatService {
  private readonly timeoutMs: number;

  constructor(private readonly deps: ChatServiceDeps) {
    this.timeoutMs = deps.timeoutMs ?? CHAT_TIMEOUT_MS;
  }

  async handleMessage(input: {
    participantId: string;
    text: string;
    lang: ChatLang;
  }): Promise<ChatReply> {
    const text = input.text.trim();
    if (text.length === 0 || text.length > TEXT_MAX) {
      throw new ValidationError('text', `Write a message of 1 to ${TEXT_MAX} characters`);
    }
    const { identity } = this.deps;
    const before = await identity.getParticipant(input.participantId);

    const turn = await this.askModel(
      buildSystemPrompt(input.lang, before),
      buildUserMessage(before, text),
    );

    const patch = toProfilePatch(turn.extracted);
    const after =
      Object.keys(patch).length > 0
        ? await identity.updateProfile({
            participantId: input.participantId,
            patch,
            source: 'chat',
          })
        : before;

    const newlyOutOfArea = patch.city === 'Other';
    return {
      reply: newlyOutOfArea ? `${turn.reply} ${PHRASES[input.lang].outOfArea}` : turn.reply,
      progress: { done: profileProgress(after), of: 5 },
      complete: isProfileComplete(after),
      outOfArea: after.city === 'Other',
    };
  }

  private async askModel(system: string, userMessage: string) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ChatModelError('timeout')), this.timeoutMs);
    });
    try {
      const response = await Promise.race([
        this.deps.llm.complete({
          system,
          messages: [{ role: 'user', content: userMessage }],
          jsonSchema: TURN_JSON_SCHEMA,
          timeoutMs: this.timeoutMs,
          model: MODELS.default,
          maxTokens: 600,
        }),
        deadline,
      ]);
      const parsed = turnSchema.safeParse(response.json);
      if (!parsed.success) throw new ChatModelError('invalid', { cause: parsed.error });
      return parsed.data;
    } catch (error) {
      if (error instanceof ChatModelError) throw error;
      if (error instanceof LlmTimeout) throw new ChatModelError('timeout', { cause: error });
      if (error instanceof LlmInvalidOutput) throw new ChatModelError('invalid', { cause: error });
      if (error instanceof LlmUnavailable)
        throw new ChatModelError('unavailable', { cause: error });
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}
