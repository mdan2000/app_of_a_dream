/**
 * Demo mode: the person's DEGE inbox for agents that browse rather than use MCP.
 * GET /agent/inbox?email=... returns plain text: where the meetup stands, what to do next, and
 * DEGE's latest message with its Yes / No links. Each read waits up to 25 s for news, so an agent
 * that keeps reading it follows the whole story in one conversation.
 */
import { demoMode } from '@/modules/demo/config';
import { demoUpdatesWaiting } from '@/modules/demo/agent-status';
import { EMAIL_PATTERN } from '@/modules/demo/join';
import { log } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

export async function GET(request: Request): Promise<Response> {
  if (!demoMode()) return new Response('Not found', { status: 404 });
  const email = new URL(request.url).searchParams.get('email')?.trim() ?? '';
  if (!EMAIL_PATTERN.test(email) || email.length > 320) {
    return text('Open /agent/inbox?email=EMAIL with your person’s email address.', 400);
  }
  try {
    const update = await demoUpdatesWaiting(email);
    return text(
      [
        `Status: ${update.status}`,
        update.message,
        ...(update.email ? ['', "DEGE's latest message:", '', update.email] : []),
      ].join('\n'),
    );
  } catch (error) {
    log.error('demo.inbox_failed', { detail: { error } });
    return text('Something went wrong. Try again in a minute.', 500);
  }
}
