import Anthropic from '@anthropic-ai/sdk';
import {
  DEFAULT_LLM_TIMEOUT_MS,
  LlmInvalidOutput,
  LlmTimeout,
  LlmUnavailable,
  MODELS,
  type LlmModel,
  type LlmPort,
  type LlmRequest,
  type LlmResponse,
} from '@/contracts/llm';
import { DEFAULT_LLM_TOTAL_BUDGET_MS } from '@/lib/config';
import { log } from '@/lib/log';

/** The request this adapter sends (a subset of the beta Messages create params). */
export interface MessagesParams {
  model: LlmModel;
  max_tokens: number;
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  output_config?: { format: { type: 'json_schema'; schema: Record<string, unknown> } };
  betas: ['server-side-fallback-2026-07-01'];
  fallbacks: 'default';
}

export interface MessagesReply {
  content: Array<{ type: string; text?: string }>;
  usage: { input_tokens: number; output_tokens: number };
  stop_reason: string | null;
}

/** The slice of the Anthropic client this adapter uses; tests pass a scripted fake. */
export interface MessagesClient {
  create(params: MessagesParams, options: { signal: AbortSignal }): Promise<MessagesReply>;
}

export interface LlmCallRecord {
  model: string;
  inputTokens: number;
  outputTokens: number;
  ms: number;
}

export interface AnthropicLlmOptions {
  client: MessagesClient;
  /** Persists one llm_call row (best effort). */
  recordCall: (call: LlmCallRecord) => Promise<void>;
  /**
   * Whole call, both attempts and the backoff (default 41 000 ms). Never below the request's own
   * timeoutMs, so it cannot cut that attempt short.
   */
  totalBudgetMs?: number;
  /** Per-attempt default when the request sets none (default 20 000 ms). */
  attemptTimeoutMs?: number;
  backoffMs?: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

const DEFAULT_MAX_TOKENS = 4_000;

/** Wraps the official SDK client. SDK retries are off: this adapter owns the retry budget. */
export function anthropicMessagesClient(apiKey: string): MessagesClient {
  const sdk = new Anthropic({ apiKey, maxRetries: 0 });
  return {
    create: (params, options) =>
      sdk.beta.messages.create({ ...params, stream: false }, { signal: options.signal }),
  };
}

function isRetryable(error: unknown): boolean {
  if (error instanceof Anthropic.APIUserAbortError) return false;
  if (error instanceof Anthropic.APIConnectionError) return true;
  if (error instanceof Anthropic.APIError) {
    return error.status === 429 || (error.status !== undefined && error.status >= 500);
  }
  return false;
}

/**
 * LlmPort over the Claude API (C9). Timeout per attempt via AbortController (NFR2.1); one retry
 * on 429/5xx/connection errors after ~1 s jittered backoff, then LlmUnavailable; the whole call
 * stays inside the total budget so it ends before the route's maxDuration (60 s).
 * Requests opt into server-side refusal fallbacks (`fallbacks: "default"`).
 */
export class AnthropicLlm implements LlmPort {
  private readonly totalBudgetMs: number;
  private readonly attemptTimeoutMs: number;
  private readonly backoffMs: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly random: () => number;

  constructor(private readonly options: AnthropicLlmOptions) {
    this.totalBudgetMs = options.totalBudgetMs ?? DEFAULT_LLM_TOTAL_BUDGET_MS;
    this.attemptTimeoutMs = options.attemptTimeoutMs ?? DEFAULT_LLM_TIMEOUT_MS;
    this.backoffMs = options.backoffMs ?? 1_000;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.random = options.random ?? Math.random;
  }

  async complete(request: LlmRequest): Promise<LlmResponse> {
    const model = request.model ?? MODELS.default;
    const params: MessagesParams = {
      model,
      max_tokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
      system: request.system,
      messages: request.messages.map((m) => ({ role: m.role, content: m.content })),
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      ...(request.jsonSchema
        ? {
            output_config: { format: { type: 'json_schema' as const, schema: request.jsonSchema } },
          }
        : {}),
    };
    const perAttempt = request.timeoutMs ?? this.attemptTimeoutMs;
    // A caller that sets its own timeout owns its time budget (U3 grouping: up to 40 s per batch
    // inside the round's deadline): the total budget never cuts that attempt shorter.
    const budget =
      request.timeoutMs === undefined
        ? this.totalBudgetMs
        : Math.max(this.totalBudgetMs, request.timeoutMs);
    const started = Date.now();
    let lastError: unknown;

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const remaining = budget - (Date.now() - started);
      if (remaining <= 0) throw new LlmTimeout();
      const reply = await this.attempt(params, Math.min(perAttempt, remaining)).catch(
        (error: unknown) => {
          if (error instanceof LlmTimeout) throw error;
          if (!isRetryable(error)) {
            throw new LlmUnavailable('The model request failed', { cause: error });
          }
          lastError = error;
          return null;
        },
      );
      if (reply) return this.finish(model, reply, started, request);
      if (attempt === 1) {
        const wait = Math.round(this.backoffMs * (0.75 + this.random() * 0.5));
        const left = budget - (Date.now() - started);
        if (left <= wait) throw new LlmUnavailable('No time left to retry', { cause: lastError });
        await this.sleep(wait);
      }
    }
    log.warn('llm.unavailable', { detail: { model, error: lastError } });
    throw new LlmUnavailable('The model service is unavailable', { cause: lastError });
  }

  private async attempt(params: MessagesParams, timeoutMs: number): Promise<MessagesReply> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    try {
      return await this.options.client.create(params, { signal: controller.signal });
    } catch (error) {
      if (timedOut) throw new LlmTimeout();
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  private async finish(
    model: LlmModel,
    reply: MessagesReply,
    started: number,
    request: LlmRequest,
  ): Promise<LlmResponse> {
    const ms = Date.now() - started;
    const call: LlmCallRecord = {
      model,
      inputTokens: reply.usage.input_tokens,
      outputTokens: reply.usage.output_tokens,
      ms,
    };
    log.info('llm.call', { detail: call });
    try {
      await this.options.recordCall(call);
    } catch (error) {
      log.error('llm.record_failed', { detail: { model, error } });
    }

    if (reply.stop_reason === 'refusal')
      throw new LlmInvalidOutput('The model declined the request');
    const text = reply.content
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('');
    if (!request.jsonSchema) return { text };
    try {
      return { text, json: JSON.parse(text) as unknown };
    } catch {
      throw new LlmInvalidOutput('The model did not return valid JSON');
    }
  }
}
