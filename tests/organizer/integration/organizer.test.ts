import { mcpRequest } from '../../u6/harness';
import { useServices } from '@/stubs/register';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/db';
import { advance, tick } from '@/modules/demo/driver';
import { resetAndStart } from '@/modules/demo/reset';
import { demoUpdates, demoAnswer } from '@/modules/demo/agent-status';
import { listEvents } from '@/modules/demo/store';
import { fictionalInbox } from '@/modules/organizer/guests';
import type { Agent } from '@/modules/organizer/agent';
import { sendOnce, type Mail } from '@/modules/organizer/mail';

const alex = 'alex@example.test';
beforeEach(() => {
  useServices(null);
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('LOCAL_REHEARSAL', 'true');
  vi.stubEnv('DEMO_MODE', 'true');
  vi.stubEnv('DEMO_PERSON_NAME', 'Alex');
  vi.stubEnv('DEMO_PERSON_EMAIL', alex);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

// Test double for tool calls. Receives only message text and current meeting facts.
const agent: Agent = async (input) => {
  if (input.event === 'group_formed')
    return {
      name: 'send_venue_email',
      input: {
        count: input.table.guests.length,
        when: input.table.when,
        priceEUR: input.table.priceEUR,
      },
    };
  if (input.event === 'host_reply')
    return input.reply === 'Checking'
      ? { name: 'wait', input: { reason: 'Not yet agreed' } }
      : {
          name: input.phase === 'initial' ? 'approve_meeting' : 'confirm_meeting',
          input: { count: input.table.guests.length, acceptsExactRequest: true, priceEUR: 0 },
        };
  if (input.event === 'guest_replies')
    return {
      name: 'record_responses',
      input: {
        answers: input.messages.map((m) => ({
          from: m.from,
          answer: /skip|sit this/.test(m.text) ? 'no' : 'yes',
        })),
      },
    };
  return {
    name: Object.values(input.answers).includes('no')
      ? 'request_reconfirmation'
      : 'request_final_headcount',
    input: {},
  };
};

it.each([
  [4, false],
  [5, false],
  [4, true],
] as const)(
  'finishes with %i guests from actual replies and fresh MCP answers (direct=%s)',
  async (count, direct) => {
    const run = await resetAndStart(direct, true, true);
    const { POST } = await import('@/app/api/mcp/route');
    let id = 0;
    async function call(name: string, args: object = {}) {
      const response = await POST(
        mcpRequest(++id, 'tools/call', {
          name,
          arguments: { linkCode: run.runId, ...args },
        }),
      );
      const { result } = await response.json();
      expect(result.isError).not.toBe(true);
      return result.structuredContent;
    }
    const intro = await call('introduce_person', {
      description: JSON.stringify({
        city: 'Madrid',
        interestsGoals: 'AI startups and seed funding',
      }),
    });
    expect(intro.status).toBe('needs_more');
    const signup = await call('answer_questions', {
      answers: intro.questions.map((question: string) => ({
        question: String(question),
        answer: JSON.stringify({
          comfortLevel: 4,
          preferredGroupSize: 'small',
          freeSlots: ['weekday-evening'],
          budgetMax: 0,
          helpWith: 'Outbound automation',
        }),
      })),
    });
    expect(signup.status).toBe('complete');
    expect((await tick())?.step).toBe('await_profile');
    const sent: string[] = [];
    let polls = 0;
    let deliveries = 0;
    let previous: string | undefined;
    const mail: Mail = {
      delivered: async () => ++deliveries > 1,
      async send(phase, subject, body, approval) {
        if (phase === 'final')
          expect(approval).toEqual({
            initial: { id: 'initial', threadId: 'host' },
            replyId: 'initialreply',
          });
        else expect(approval).toBeUndefined();
        if (phase === 'signal') {
          expect(polls).toBeGreaterThanOrEqual(3);
          expect(subject).toBe('DEGE-' + run.runId.slice(-6).toUpperCase());
          expect(body).toContain('Price: free (0 EUR)');
          expect(body).toContain('Proposed group:');
        }
        sent.push(phase + ' ' + body);
        return { id: phase, threadId: phase === 'signal' ? 'signal' : 'host' };
      },
      async latest(receipt) {
        polls++;
        if (polls < 3) return { id: 'pending', text: 'Checking' };
        return { id: receipt.id + 'reply', text: 'Yes, agreed.' };
      },
    };
    const ports = {
      agent,
      mail,
      inbox: async (i: Parameters<typeof fictionalInbox>[0]) =>
        i.to === 'Marta' && count === 5
          ? { from: i.to, text: 'I can still come.' }
          : fictionalInbox(i),
    };
    expect((await advance(ports, 'wrong-run'))?.step).toBe('await_profile');
    let answered = 0;
    for (let n = 0; n < 40; n++) {
      await prisma.$executeRaw`UPDATE demo_run SET data=data-'nextAt'`;
      const now = (await advance(ports, run.runId))!;
      expect(now.data.organizer?.hold).toBeUndefined();
      expect(now.step).not.toBe('failed');
      if (polls < 3) expect(await prisma.invitation.count()).toBe(0);
      if (now.step === 'done') break;
      const update = await demoUpdates(alex, run.runId);
      if (deliveries === 1) {
        expect(update.status).toBe('waiting');
        expect(
          (
            await demoAnswer(alex, 'yes', {
              runId: run.runId,
              version: now.data.personEmail?.version,
            })
          ).status,
        ).toBe('waiting');
      }
      if (update.status === 'invited') {
        expect(update.eligible).toBe(true);
        expect(update.version).toBeTruthy();
        expect(update.version).not.toBe(previous);
        expect(
          (await demoAnswer(alex, 'yes', { runId: run.runId, version: previous })).status,
        ).toBe('waiting');
        previous = update.version;
        expect(await call('get_updates')).toMatchObject({
          eligible: true,
          version: update.version,
        });
        expect(
          await call('answer_meeting', { answer: 'yes', version: update.version }),
        ).toMatchObject({ status: 'answered' });
        answered++;
      }
    }
    expect((await call('get_updates')).status).toBe('confirmed');
    expect(answered).toBe(count === 4 ? 3 : 2);
    expect(sent).toEqual([
      expect.stringContaining('confirm 6 guests'),
      ...(direct ? [] : [expect.stringContaining('signal DEGE · Simulated proposal for Alex')]),
      expect.stringContaining('confirm ' + count + ' guests'),
    ]);
    const events = await listEvents(run.runId);
    expect(events.filter((e) => e.kind === 'signal')).toHaveLength(direct ? 0 : 1);
    expect(events.filter((e) => e.kind === 'organizer_receipt')).toHaveLength(0);
    expect(events.find((e) => e.kind === 'provider_sent_initial')?.body).toMatch(
      /^Can you confirm 6 guests/,
    );
    expect(events.filter((e) => e.kind === 'wait')).toHaveLength(1);
    expect(events.find((e) => e.kind === 'confirmed')?.title.includes('Marta')).toBe(count === 5);
    expect(await prisma.invitation.count({ where: { response: 'yes' } })).toBe(count);
  },
);

it('does not send again after an uncertain delivery', async () => {
  const run = await resetAndStart(true, true, true);
  const mail = {
    delivered: vi.fn(),
    send: vi.fn().mockRejectedValue(Error('timeout')),
    latest: vi.fn(),
  };
  await expect(sendOnce(mail, run.runId, 'initial', 'request')).rejects.toThrow('timeout');
  await expect(sendOnce(mail, run.runId, 'initial', 'request')).rejects.toThrow('uncertain');
  expect(mail.send).toHaveBeenCalledTimes(1);
});

it('stops before inviting anyone if the host offers fewer seats', async () => {
  const run = await resetAndStart(true, true, true);
  await prisma.participant.update({
    where: { email: alex },
    data: {
      city: 'Madrid',
      interestsGoals: 'AI startups',
      comfortLevel: 4,
      preferredGroupSize: 'medium',
      freeSlots: ['weekday_evening'],
      budgetMax: 30,
      profileStatus: 'complete',
    },
  });
  const inbox = vi.fn();
  const mail: Mail = {
    delivered: async () => true,
    send: vi.fn().mockResolvedValue({ threadId: 'one', id: 'out' }),
    latest: async () => ({ id: 'counter', text: 'Four only' }),
  };
  const counter: Agent = async (i) =>
    i.event === 'host_reply'
      ? { name: 'approve_meeting', input: { count: 4, acceptsExactRequest: true, priceEUR: 0 } }
      : agent(i);
  for (let n = 0; n < 8; n++) {
    await prisma.$executeRaw`UPDATE demo_run SET data=data-'nextAt'`;
    await advance({ mail, inbox, agent: counter }, run.runId);
  }
  expect((await tick())?.data.organizer?.hold).toMatch(/terms differ/);
  expect(await prisma.invitation.count()).toBe(0);
  expect(inbox).not.toHaveBeenCalled();
  expect(mail.send).toHaveBeenCalledTimes(1);
});

it('uses the Anthropic tool protocol with no live request', async () => {
  const { claudeAgent, choose } = await import('@/modules/organizer/agent');
  const fetcher = vi.fn(async () =>
    Response.json({
      type: 'message',
      role: 'assistant',
      id: 'fixture',
      model: 'fixture',
      stop_reason: 'tool_use',
      usage: { input_tokens: 100, output_tokens: 20 },
      content: [
        {
          type: 'tool_use',
          id: 'call',
          name: 'record_responses',
          input: { answers: [{ from: 'A', answer: 'no' }] },
        },
      ],
    }),
  );
  vi.stubGlobal('fetch', fetcher);
  try {
    const decision = await choose(claudeAgent('test-only'), {
      event: 'guest_replies',
      round: 1,
      table: { venue: 'Room', priceEUR: 0, guests: ['A', 'B', 'C'], when: 'Thursday' },
      messages: [{ from: 'A', text: 'I have to sit this out.' }],
    });
    expect(decision.answers).toEqual([{ from: 'A', answer: 'no' }]);
    const call = vi.mocked(fetch).mock.calls[0]!;
    const body = JSON.parse(String(call[1]?.body));
    expect(body.tool_choice).toEqual({ type: 'auto', disable_parallel_tool_use: true });
    expect(body.tools.map((t: { name: string }) => t.name)).toEqual(['record_responses', 'review']);
    expect(body.messages[0].content).toContain('I have to sit this out.');
    expect(await prisma.llmCall.count({ where: { model: 'fixture' } })).toBe(1);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('preserves an MCP response that arrives after the worker reads the round', async () => {
  const { recordAnswer, saveRun, latestRun } = await import('@/modules/demo/store');
  const run = await resetAndStart(true, true, true);
  run.data.answers = { '0': { guest: 'yes' } };
  await recordAnswer(run.runId, 0, 'personal', 'no');
  await saveRun(run.runId, 'deciding', run.data);
  expect((await latestRun())?.data.answers['0']).toEqual({ guest: 'yes', personal: 'no' });
});
