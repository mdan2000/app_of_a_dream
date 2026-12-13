import { expect, it } from 'vitest';
import { choose, type Input } from '@/modules/organizer/agent';

const table = { venue: 'Room', priceEUR: 0, guests: ['A', 'B', 'C'], when: 'Thursday' };
const input: Input = {
  event: 'host_reply',
  phase: 'initial',
  request: 'Three people',
  reply: 'Yes',
  table,
};
it.each([
  { count: 2, priceEUR: 0, acceptsExactRequest: true },
  { count: 3, priceEUR: 40, acceptsExactRequest: true },
  { count: 3, priceEUR: 0, acceptsExactRequest: false },
])('blocks mismatched terms %j', async (args) => {
  expect((await choose(async () => ({ name: 'approve_meeting', input: args }), input)).name).toBe(
    'review',
  );
});
it('rejects out-of-phase tools', async () => {
  await expect(choose(async () => ({ name: 'confirm_meeting', input: {} }), input)).rejects.toThrow(
    'not available',
  );
});
it('rejects invented or duplicate senders', async () => {
  for (const from of ['A', 'C']) {
    await expect(
      choose(
        async () => ({
          name: 'record_responses',
          input: {
            answers: [
              { from: 'A', answer: 'yes' },
              { from, answer: 'no' },
            ],
          },
        }),
        {
          table,
          event: 'guest_replies',
          round: 0,
          messages: [
            { from: 'A', text: 'yes' },
            { from: 'B', text: 'no' },
          ],
        },
      ),
    ).rejects.toThrow('sender');
  }
});
it('cannot finalize a changed group without reconfirmation', async () => {
  await expect(
    choose(async () => ({ name: 'request_final_headcount', input: {} }), {
      table,
      event: 'round_complete',
      answers: { A: 'yes', B: 'no', C: 'yes' },
    }),
  ).rejects.toThrow('conflicts');
});
