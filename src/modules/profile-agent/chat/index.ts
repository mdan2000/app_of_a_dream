import { FakeLlm } from '@/lib/llm/fake';
import { getLlm } from '@/lib/llm/port';
import { services } from '@/stubs/register';
import { fakeChatResponder } from './fake-responder';
import { ChatService } from './service';

export { ChatModelError, ChatService } from './service';

let fake: FakeLlm | null = null;

/** LLM_MODE=fake uses U2's deterministic conversational fake; otherwise the shared getLlm(). */
export function chatService(): ChatService {
  const llm =
    process.env.LLM_MODE === 'fake' ? (fake ??= new FakeLlm(fakeChatResponder)) : getLlm();
  return new ChatService({ identity: services().identity, llm });
}
