import { it, expect } from 'vitest';
import { prisma } from '@/lib/db';
import { readHistory, saveTurn } from '@/modules/profile-agent/chat/history';
import { services } from '@/stubs/register';

it('stores ordered exchanges by participant and deletes them with the profile', async () => {
  const participant = async (name: string) =>
    (await services().identity.signInParticipant({ name, email: name + '@example.test' }))
      .participantId;
  const id = await participant('Lara');
  const other = await participant('Sam');
  const result = {
    reply: 'What city?',
    complete: false,
    progress: { done: 4, of: 5 as const },
    outOfArea: false,
  };
  await saveTurn(id, '15 euros', result);
  await saveTurn(id, 'Madrid', {
    ...result,
    reply: 'All set',
    complete: true,
    progress: { done: 5, of: 5 },
  });
  expect(await readHistory(id)).toEqual([
    { role: 'user', text: '15 euros' },
    { role: 'agent', text: 'What city?' },
    { role: 'user', text: 'Madrid' },
    { role: 'agent', text: 'All set' },
  ]);
  expect(await readHistory(other)).toEqual([]);
  expect((await prisma.chatConversation.findUnique({ where: { participantId: id } }))?.status).toBe(
    'complete',
  );
  await prisma.participant.delete({ where: { participantId: id } });
  expect(await readHistory(id)).toEqual([]);
});
