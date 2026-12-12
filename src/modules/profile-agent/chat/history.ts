import { z } from 'zod';
import { prisma, withDb } from '@/lib/db';
import type { ChatReply } from './service';

const exchange = z.object({ question: z.string(), reply: z.string() });
export interface Bubble {
  role: 'user' | 'agent';
  text: string;
}

/** Only the server-provided session ID is accepted by callers. */
export async function readHistory(participantId: string): Promise<Bubble[]> {
  const row = await withDb(() =>
    prisma.chatConversation.findUnique({ where: { participantId }, select: { messages: true } }),
  );
  return z
    .array(exchange)
    .parse(row?.messages.slice(-30) ?? [])
    .flatMap(({ question, reply }): Bubble[] => [
      { role: 'user', text: question },
      { role: 'agent', text: reply },
    ]);
}

/** Append a pair atomically, so concurrent appends cannot overwrite earlier turns. */
export async function saveTurn(participantId: string, text: string, result: ChatReply) {
  const turn = { question: text, reply: result.reply };
  const status = result.complete ? 'complete' : 'incomplete';
  await withDb(() =>
    prisma.chatConversation.upsert({
      where: { participantId },
      create: { participantId, messages: [turn], status },
      update: { messages: { push: turn }, status },
      select: { conversationId: true },
    }),
  );
}
