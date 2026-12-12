import { it, expect, vi } from 'vitest';
import { AnthropicLlm, anthropicMessagesClient } from '@/lib/llm/anthropic';
import { ChatService } from '@/modules/profile-agent/chat/service';
import { MODELS } from '@/contracts/llm';
import { MemoryWorld } from '../../../u1/fakes/memory-world';

it('sends a structured request through the SDK and only accepts profile fields', async () => {
  const participant = await new MemoryWorld().addParticipant({
    name: 'Sam',
    email: 'private@example.test',
  });
  const extracted = {
    interestsGoals: 'Design',
    helpWith: 'Prototypes',
    city: 'Madrid',
    budgetMax: 0,
    comfortLevel: 3,
    preferredGroupSize: 'small',
    freeSlots: ['weekday-morning'],
    invitationChannel: 'agent',
  };
  const request = vi.fn(async (_url: unknown, _init: RequestInit) =>
    Response.json({
      id: 'msg_demo',
      type: 'message',
      role: 'assistant',
      model: MODELS.default,
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify({ reply: 'Ready', extracted }) }],
      usage: { input_tokens: 50, output_tokens: 30 },
    }),
  );
  vi.stubGlobal('fetch', request);
  try {
    const recordCall = vi.fn();
    const llm = new AnthropicLlm({
      client: anthropicMessagesClient('local-test-only'),
      recordCall,
    });
    const updateProfile = vi.fn(async ({ patch }) => ({ ...participant, ...patch }));
    const chat = new ChatService({
      identity: { getParticipant: async () => participant, updateProfile },
      llm,
    });
    const answer = await chat.handleMessage({
      participantId: participant.participantId,
      text: 'I can help with prototypes',
      lang: 'en',
    });
    expect(answer.complete).toBe(true);
    expect(request).toHaveBeenCalledOnce();
    const body = JSON.parse(String(request.mock.calls[0]![1].body));
    expect(body.model).toBe(MODELS.default);
    expect(body.output_config.format.type).toBe('json_schema');
    expect(JSON.stringify(body)).not.toContain(participant.email);
    expect(updateProfile.mock.calls[0]![0].patch).not.toHaveProperty('invitationChannel');
    expect(recordCall).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});
