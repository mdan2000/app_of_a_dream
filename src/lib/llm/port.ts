import type { LlmPort } from '@/contracts/llm';
import { runtimeConfig } from '@/lib/config';
import { prisma, withDb } from '@/lib/db';
import { AnthropicLlm, anthropicMessagesClient, type LlmCallRecord } from './anthropic';
import { FakeLlm } from './fake';

export type { LlmPort } from '@/contracts/llm';

/** Persists Claude spend (monitoring-design: llm_call, one row per call). */
export async function recordLlmCall(call: LlmCallRecord): Promise<void> {
  await withDb(() => prisma.llmCall.create({ data: call }));
}

let instance: LlmPort | null = null;

/**
 * The app's LlmPort. `LLM_MODE=fake` (tests, CI, e2e) never touches the network or the key.
 */
export function getLlm(): LlmPort {
  if (process.env.LLM_MODE === 'fake') {
    instance = instance instanceof FakeLlm ? instance : new FakeLlm();
    return instance;
  }
  if (!instance || instance instanceof FakeLlm) {
    const config = runtimeConfig();
    instance = new AnthropicLlm({
      client: anthropicMessagesClient(config.anthropicApiKey!),
      recordCall: recordLlmCall,
      totalBudgetMs: config.llmTotalBudgetMs,
    });
  }
  return instance;
}
