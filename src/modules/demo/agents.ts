/**
 * The simulated personal agents. Each reads DEGE's latest email and answers for its person,
 * from a short note about how that person feels (the persona). Claude decides; when Claude is
 * off (LLM_MODE=fake) or fails, the script's answer keeps the demo going.
 */
import { MODELS, type LlmPort } from '@/contracts/llm';
import type { Role } from './people';

export interface AgentDecision {
  answer: 'yes' | 'no';
  reason: string;
  /** True when the script answered because Claude could not. */
  scripted: boolean;
}

/** The answer the story needs: the decliner leaves first, the follower leaves once they are gone. */
export function scriptedAnswer(role: Role, declinerGoing: boolean): 'yes' | 'no' {
  if (role === 'decliner') return 'no';
  if (role === 'follower') return declinerGoing ? 'yes' : 'no';
  return 'yes';
}

const SCHEMA = {
  type: 'object',
  properties: {
    answer: { type: 'string', enum: ['yes', 'no'] },
    reason: { type: 'string' },
  },
  required: ['answer', 'reason'],
  additionalProperties: false,
};

export async function decide(
  llm: LlmPort | null,
  input: {
    name: string;
    persona: string;
    email: string;
    role: Role;
    declinerGoing: boolean;
  },
): Promise<AgentDecision> {
  const fallback = scriptedAnswer(input.role, input.declinerGoing);
  if (llm) {
    try {
      const response = await llm.complete({
        model: MODELS.default,
        timeoutMs: 15_000,
        maxTokens: 300,
        system:
          `You are the personal AI agent of ${input.name}. You read ${input.name}'s email and answer ` +
          'meeting invitations on their behalf, without asking them. What you know about how they feel: ' +
          input.persona +
          ' Read the email from DEGE (the meeting organiser) and decide whether ' +
          `${input.name} goes. Answer "yes" or "no", with one short sentence in the third person ` +
          `explaining why (for example "${input.name} is in: ..." or "${input.name} will skip it: ...").`,
        messages: [{ role: 'user', content: input.email }],
        jsonSchema: SCHEMA,
      });
      const json = response.json as { answer?: string; reason?: string } | undefined;
      if ((json?.answer === 'yes' || json?.answer === 'no') && json.reason?.trim()) {
        return { answer: json.answer, reason: json.reason.trim().slice(0, 300), scripted: false };
      }
    } catch {
      // Fall through to the script.
    }
  }
  return {
    answer: fallback,
    reason:
      fallback === 'yes'
        ? `${input.name} is in.`
        : input.role === 'follower'
          ? `${input.name} will skip it without the person they wanted to meet.`
          : `${input.name} can't make it this time.`,
    scripted: true,
  };
}
