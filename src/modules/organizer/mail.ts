import { proposalSubject } from '../demo/instinct-draft';
import { z } from 'zod';
import { prisma } from '@/lib/db';

export type Phase = 'initial' | 'final' | 'signal';
export type Receipt = { threadId: string; id: string };
export type Reply = { id: string; text: string };
type Approval = { initial: Receipt; replyId: string };
export interface Mail {
  send(phase: Phase, subject: string, body: string, approval?: Approval): Promise<Receipt>;
  delivered(receipt: Receipt, subject: string, issued: number): Promise<boolean>;
  latest(receipt: Receipt): Promise<Reply | null>;
}

// Reserve before calling Gmail. A crash or uncertain send must never cause a duplicate.
export async function sendOnce(
  mail: Mail,
  runId: string,
  phase: Phase,
  body: string,
  approval?: Approval,
) {
  const eventId = 'organizer-' + runId + '-' + phase;
  if ((phase === 'final') !== Boolean(approval)) throw Error('Invalid host approval context');
  const previous = await prisma.demoEvent.findUnique({ where: { eventId } });
  if (previous) {
    if (previous.kind === 'sending')
      throw Error('Verify uncertain Gmail delivery before continuing');
    const receipt = z
      .object({ id: z.string(), threadId: z.string(), body: z.literal(body) })
      .parse(JSON.parse(previous.body!));
    if (approval && receipt.threadId !== approval.initial.threadId)
      throw Error('Wrong saved thread');
    return { id: receipt.id, threadId: receipt.threadId };
  }
  const subject =
    phase === 'signal'
      ? proposalSubject(runId)
      : 'Table confirmation for DEGE (' + runId.slice(-8).toUpperCase() + ')';
  await prisma.demoEvent.create({
    data: { eventId, runId, actor: 'dege', kind: 'sending', title: subject },
  });
  const receipt = await mail.send(phase, subject, body, approval);
  if (approval && receipt.threadId !== approval.initial.threadId) throw Error('Wrong Gmail thread');
  await prisma.$transaction([
    prisma.demoEvent.update({
      where: { eventId },
      data: { kind: 'organizer_receipt', body: JSON.stringify({ ...receipt, body }) },
    }),
    prisma.demoEvent.create({
      data: { runId, actor: 'dege', kind: 'provider_sent_' + phase, title: subject, body },
    }),
  ]);
  return receipt;
}

interface Part {
  mimeType?: string;
  body?: { data?: string };
  parts?: Part[];
  filename?: string;
  headers?: { name: string; value: string }[];
}
function plain(part: Part): string {
  if (part.filename) return '';
  if (part.mimeType === 'text/plain' && part.body?.data)
    return Buffer.from(part.body.data, 'base64url').toString('utf8');
  return part.parts?.map(plain).find(Boolean) ?? '';
}
interface GmailMessage {
  id: string;
  payload: Part;
  labelIds?: string[];
}
function header(m: GmailMessage, key: string) {
  return m.payload.headers?.find((h) => h.name.toLowerCase() === key)?.value.trim() ?? '';
}
function messageId(message: GmailMessage) {
  const id = header(message, 'message-id');
  if (
    message.payload.headers?.filter((h) => h.name.toLowerCase() === 'message-id').length !== 1 ||
    !/^<[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9.-]+>$/.test(id)
  )
    throw Error('Missing or invalid Gmail Message-ID');
  return id;
}
export function latestReply(
  messages: GmailMessage[],
  receipt: Receipt,
  host: string,
): Reply | null {
  const sent = messages.findIndex((m) => m.id === receipt.id);
  if (sent < 0) return null;
  const parent = messageId(messages[sent]!);
  for (const m of messages.slice(sent + 1).reverse()) {
    if (
      m.payload.headers?.filter((h) => h.name.toLowerCase() === 'from').length !== 1 ||
      m.payload.headers?.filter((h) => h.name.toLowerCase() === 'in-reply-to').length !== 1 ||
      (header(m, 'auto-submitted') && header(m, 'auto-submitted').toLowerCase() !== 'no')
    )
      continue;
    const from = header(m, 'from').toLowerCase();
    if (from !== host && !/^[^<>,]*<[^<>]+>$/.test(from)) continue;
    if (from !== host && !from.endsWith('<' + host + '>')) continue;
    if (
      header(m, 'in-reply-to') !== parent ||
      m.labelIds?.some((l) => ['DRAFT', 'SPAM', 'TRASH', 'SENT'].includes(l))
    )
      continue;
    const text = plain(m.payload)
      .split(/\r?\n(?:On .+ wrote:|El .+ escribió:|>)/)[0]!
      .trim();
    if (!text || text.length > 4000) throw Error('Host reply needs manual review');
    return { id: m.id, text };
  }
  return null;
}

export function gmail(token: string, hostAddress: string, selfAddress: string): Mail {
  const host = z.email().parse(hostAddress).toLowerCase();
  const self = z.email().parse(selfAddress).toLowerCase();
  if (host === self || !token) throw Error('Use separate test sender and host accounts');
  async function api(path: string, body?: object) {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/' + path, {
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
    if (!res.ok) throw Error('Gmail returned ' + res.status);
    return res.json();
  }
  async function messagesFor(receipt: Receipt): Promise<GmailMessage[]> {
    const thread = await api('threads/' + encodeURIComponent(receipt.threadId) + '?format=full');
    if (thread.id !== receipt.threadId) throw Error('Wrong Gmail thread');
    return thread.messages;
  }
  return {
    async send(phase, subject, body, approval) {
      if ((phase === 'final') !== Boolean(approval)) throw Error('Invalid host approval context');
      if ((await api('profile')).emailAddress?.toLowerCase() !== self)
        throw Error('Unexpected Gmail account');
      if (/[\r\n]/.test(subject)) throw Error('Invalid subject');
      const headers: string[] = [];
      if (approval) {
        const { initial, replyId } = approval;
        const messages = await messagesFor(initial);
        const request = messages.find((m) => m.id === initial.id);
        const reply = messages.find((m) => m.id === replyId);
        if (
          !request ||
          !reply ||
          header(request, 'subject') !== subject ||
          header(request, 'to').toLowerCase() !== host ||
          latestReply(messages, initial, host)?.id !== replyId
        )
          throw Error('Cannot verify the approved host reply');
        const parent = messageId(reply);
        headers.push('In-Reply-To: ' + parent, 'References: ' + messageId(request) + ' ' + parent);
      }
      const raw = Buffer.from(
        [
          'From: ' + self,
          'To: ' + (phase === 'signal' ? self : host),
          'Subject: ' + subject,
          ...headers,
          'MIME-Version: 1.0',
          'Content-Type: text/plain; charset=UTF-8',
          '',
          'Simulation only. No real reservation.',
          '',
          body,
        ].join('\r\n'),
      ).toString('base64url');
      return z
        .object({ id: z.string().min(1), threadId: z.string().min(1) })
        .parse(
          await api(
            'messages/send',
            approval ? { raw, threadId: approval.initial.threadId } : { raw },
          ),
        );
    },
    async delivered(receipt, subject, issued) {
      const message = await api('messages/' + encodeURIComponent(receipt.id) + '?format=metadata');
      const at = Number(message.internalDate);
      return (
        message.id === receipt.id &&
        message.threadId === receipt.threadId &&
        message.labelIds?.includes('INBOX') === true &&
        !message.labelIds.some((l: string) => ['DRAFT', 'SPAM', 'TRASH'].includes(l)) &&
        header(message, 'subject') === subject &&
        at >= issued &&
        at <= Date.now()
      );
    },
    async latest(receipt) {
      return latestReply(await messagesFor(receipt), receipt, host);
    },
  };
}
