import type { LlmPort, LlmRequest, LlmResponse } from '@/contracts/llm';

export type FakeResponder = (request: LlmRequest) => LlmResponse | Promise<LlmResponse>;

/**
 * Deterministic LlmPort for tests, CI and `LLM_MODE=fake` demos. Never calls the network.
 * Pass a responder to script replies (or throw LlmTimeout/LlmUnavailable to test fallbacks).
 */
export class FakeLlm implements LlmPort {
  readonly calls: LlmRequest[] = [];

  constructor(private readonly responder: FakeResponder = () => ({ text: 'OK' })) {}

  async complete(request: LlmRequest): Promise<LlmResponse> {
    this.calls.push(request);
    return this.responder(request);
  }
}
