/** C9 — LlmPort. Every unit tests with FakeLlm (src/lib/llm/fake.ts). */

export const MODELS = {
  /** Chat (U2) and extraction (U6). */
  default: 'claude-sonnet-5-5',
  /** Grouping callers (U3). */
  grouping: 'claude-opus-5-5',
} as const;
export type LlmModel = (typeof MODELS)[keyof typeof MODELS];

export interface LlmMessage {
  role: 'user' | 'assistant';
  /** User or agent text goes here only, never into `system` (NFR6.1). */
  content: string;
}

export interface LlmRequest {
  /** Fixed instructions written by us. */
  system: string;
  messages: LlmMessage[];
  /** When set, the reply must be JSON matching this schema; it is returned parsed in `json`. */
  jsonSchema?: Record<string, unknown>;
  /** Per-attempt timeout; default 20 000 ms. */
  timeoutMs?: number;
  model?: LlmModel;
  maxTokens?: number;
}

export interface LlmResponse {
  text: string;
  json?: unknown;
}

export interface LlmPort {
  complete(request: LlmRequest): Promise<LlmResponse>;
}

export const DEFAULT_LLM_TIMEOUT_MS = 20_000;

export class LlmTimeout extends Error {
  constructor(message = 'The model did not answer in time') {
    super(message);
    this.name = 'LlmTimeout';
  }
}

export class LlmInvalidOutput extends Error {
  constructor(message = 'The model returned output that could not be used') {
    super(message);
    this.name = 'LlmInvalidOutput';
  }
}

export class LlmUnavailable extends Error {
  constructor(message = 'The model service is unavailable', options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'LlmUnavailable';
  }
}
