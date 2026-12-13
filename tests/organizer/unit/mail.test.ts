import { afterEach, expect, it, vi } from 'vitest';
import { gmail, latestReply, sendOnce } from '@/modules/organizer/mail';
const receipt = { threadId: 'one', id: 'out' };
const host = 'venue@example.test';
const sent = {
  id: 'out',
  payload: { headers: [{ name: 'Message-ID', value: '<out@example.test>' }] },
};
const reply = (from: string, parent = '<out@example.test>') => ({
  id: 'in',
  payload: {
    headers: [
      { name: 'From', value: from },
      { name: 'In-Reply-To', value: parent },
    ],
    parts: [
      { mimeType: 'text/plain', body: { data: Buffer.from('No.\n> Yes').toString('base64url') } },
    ],
  },
});
afterEach(() => vi.unstubAllGlobals());
it('takes only a direct host response after this outgoing message', () => {
  expect(latestReply([sent, reply('Host <' + host + '>')], receipt, host)).toEqual({
    id: 'in',
    text: 'No.',
  });
  for (const other of [
    reply('other@example.test'),
    reply(host, '<old>'),
    { ...reply(host), labelIds: ['DRAFT'] },
  ]) {
    expect(latestReply([sent, other], receipt, host)).toBeNull();
  }
  expect(latestReply([reply(host), sent], receipt, host)).toBeNull();
});
it('never sends from an unrecognized account', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ emailAddress: 'other@example.test' }));
  vi.stubGlobal('fetch', fetcher);
  await expect(
    gmail('test', host, 'alex@example.test').send('initial', 'test', 'text'),
  ).rejects.toThrow('Unexpected');
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it('keeps venue requests and the wake-up signal on their respective addresses', async () => {
  const self = 'alex@example.test';
  const fetcher = vi
    .fn()
    .mockImplementation(async (url: string) =>
      Response.json(url.endsWith('profile') ? { emailAddress: self } : receipt),
    );
  vi.stubGlobal('fetch', fetcher);
  const mail = gmail('test', host, self);
  for (const phase of ['initial', 'signal'] as const) {
    await mail.send(phase, 'test', 'text');
    const post = JSON.parse(fetcher.mock.calls.at(-1)![1].body);
    expect(post.threadId).toBeUndefined();
    const raw = post.raw;
    expect(Buffer.from(raw, 'base64url').toString()).not.toMatch(/^(In-Reply-To|References):/m);
    expect(Buffer.from(raw, 'base64url').toString()).toContain(
      'To: ' + (phase === 'signal' ? self : host) + '\r\n',
    );
  }
});

it('requires the matching proposal in the inbox after issue', async () => {
  const subject = 'DEGE-123456';
  const issued = Date.now() - 3000;
  const message = {
    ...receipt,
    internalDate: String(issued + 1000),
    labelIds: ['INBOX', 'SENT'],
    payload: { headers: [{ name: 'Subject', value: subject }] },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(message)),
  );
  const mail = gmail('test', host, 'alex@example.test');
  expect(await mail.delivered(receipt, subject, issued)).toBe(true);
  expect(await mail.delivered(receipt, 'wrong', issued)).toBe(false);
  expect(await mail.delivered(receipt, subject, issued + 2000)).toBe(false);
  expect(await mail.delivered({ ...receipt, id: 'other' }, subject, issued)).toBe(false);
  message.labelIds = ['SENT'];
  expect(await mail.delivered(receipt, subject, issued)).toBe(false);
});

const events = vi.hoisted(() => new Map<string, Record<string, unknown>>());
vi.mock('@/lib/db', () => ({
  prisma: {
    demoEvent: {
      findUnique: ({ where }: { where: { eventId: string } }) => events.get(where.eventId),
      create: ({ data }: { data: { eventId?: string } }) => {
        if (data.eventId) events.set(data.eventId, data);
      },
      update: ({ where, data }: { where: { eventId: string }; data: object }) =>
        events.set(where.eventId, { ...events.get(where.eventId), ...data }),
    },
    $transaction: vi.fn(),
  },
}));
afterEach(() => events.clear());

function conversation() {
  const self = 'alex@example.test';
  const messages: Parameters<typeof latestReply>[0] = [];
  const posts: { raw: string; threadId?: string }[] = [];
  const final = { id: 'updated', threadId: 'one' };
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('profile')) return Response.json({ emailAddress: self });
    if (url.endsWith('threads/one?format=full')) return Response.json({ id: 'one', messages });
    if (!url.endsWith('messages/send')) throw Error('Unexpected API call');
    const post = JSON.parse(String(init.body));
    const raw = Buffer.from(post.raw, 'base64url').toString();
    posts.push({ ...post, raw });
    if (posts.length === 1) {
      messages.push({
        id: receipt.id,
        payload: {
          headers: [
            ...sent.payload.headers,
            { name: 'To', value: host },
            { name: 'Subject', value: raw.match(/^Subject: (.+)$/m)![1]! },
          ],
        },
      });
    }
    return Response.json(posts.length === 1 ? receipt : final);
  });
  vi.stubGlobal('fetch', fetcher);
  const approved = reply(host);
  approved.payload.headers.push({ name: 'Message-ID', value: '<approval@example.test>' });
  const mail = gmail('test', host, self);
  const approval = { initial: receipt, replyId: approved.id };
  return { messages, posts, approved, mail, approval, final };
}

it('threads the update through the approved human reply and waits for a new direct answer', async () => {
  const { messages, posts, approved, mail, approval, final } = conversation();
  await sendOnce(mail, 'run', 'initial', 'six');
  messages.push(approved);
  expect((await mail.latest(receipt))?.id).toBe(approved.id);
  const updated = await sendOnce(mail, 'run', 'final', 'five', approval);
  expect(await sendOnce(mail, 'run', 'final', 'five', approval)).toEqual(updated);
  expect(posts).toHaveLength(2);
  expect(posts[0]?.threadId).toBeUndefined();
  expect(posts[1]?.threadId).toBe('one');
  for (const { raw } of posts) {
    expect(raw).toContain(
      'From: alex@example.test\r\nTo: venue@example.test\r\nSubject: Table confirmation for DEGE (RUN)\r\n',
    );
  }
  expect(posts[1]?.raw).toContain(
    'In-Reply-To: <approval@example.test>\r\nReferences: <out@example.test> <approval@example.test>\r\n',
  );
  messages.push({
    id: final.id,
    payload: { headers: [{ name: 'Message-ID', value: '<final@example.test>' }] },
  });
  messages.push({ ...reply(host), id: 'late-initial' });
  expect(await mail.latest(updated)).toBeNull();
  messages.push({ ...reply(host, '<final@example.test>'), id: 'final-answer' });
  expect((await mail.latest(updated))?.id).toBe('final-answer');
});

it.each(['missing', 'changed', 'injected', 'wrong thread'])(
  'fails closed without a duplicate on %s approval or receipt',
  async (problem) => {
    const { messages, posts, approved, mail, approval, final } = conversation();
    await sendOnce(mail, 'run', 'initial', 'six');
    messages.push(approved);
    if (problem === 'missing') approved.payload.headers.pop();
    if (problem === 'changed') messages.push({ ...reply(host), id: 'newer' });
    if (problem === 'injected')
      approved.payload.headers.at(-1)!.value += '\r\nCc: other@example.test';
    if (problem === 'wrong thread') final.threadId = 'other';
    const send = () => sendOnce(mail, 'run', 'final', 'five', approval);
    await expect(send()).rejects.toThrow(/Message-ID|approved host reply|Wrong Gmail thread/);
    await expect(send()).rejects.toThrow('uncertain');
    expect(posts).toHaveLength(problem === 'wrong thread' ? 2 : 1);
  },
);

it('never sends a standalone update', async () => {
  const { mail, posts } = conversation();
  await expect(mail.send('final', 'test', 'five')).rejects.toThrow('approval');
  expect(posts).toHaveLength(0);
});
