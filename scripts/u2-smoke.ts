/** Explicitly opt into one synthetic, billable API check. No real profile or DB involved. */
import { AnthropicLlm, anthropicMessagesClient } from '../src/lib/llm/anthropic';
import { ChatService } from '../src/modules/profile-agent/chat/service';
import { MemoryWorld } from '../tests/u1/fakes/memory-world';
import { isProfileComplete } from '../src/modules/identity/rules';

async function main() {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!process.argv.includes('--live') || !key) {
    console.error('Requires --live and ANTHROPIC_API_KEY. No request was sent.');
    process.exitCode = 1;
    return;
  }
  const person = await new MemoryWorld().addParticipant({
    name: 'Demo',
    email: 'synthetic@example.test',
  });
  const llm = new AnthropicLlm({
    client: anthropicMessagesClient(key),
    recordCall: async ({ ms, inputTokens, outputTokens }) => {
      console.log({ ms, inputTokens, outputTokens });
    },
    totalBudgetMs: 20000,
  });
  const chat = new ChatService({
    llm,
    identity: {
      getParticipant: async () => person,
      updateProfile: async ({ patch }) => {
        const result = { ...person, ...patch };
        if (
          !isProfileComplete(result) ||
          result.city !== 'Madrid' ||
          result.budgetMax !== 0 ||
          !result.helpWith
        )
          throw Error('Incomplete extraction');
        return result;
      },
    },
  });
  const response = await chat.handleMessage({
    participantId: person.participantId,
    lang: 'es',
    text: 'Busco conocer diseñadores. Puedo ayudar con marketing. Vivo en Madrid, comodidad 4 de 5, grupo pequeño, sábados por la mañana, presupuesto 0 euros.',
  });
  if (!response.complete) throw Error('Missing fields');
  console.log('U2 live check passed');
}
main().catch((error: unknown) => {
  console.error('U2 live check failed', error instanceof Error ? error.message : 'Unknown error');
  process.exitCode = 1;
});
