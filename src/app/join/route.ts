/**
 * Demo mode: an agent that can only open links joins with one GET:
 * /join?email=...&name=...&about=... (the description of the person).
 */
import { log } from '@/lib/log';
import { demoMode } from '@/modules/demo/config';
import { EMAIL_PATTERN, joinByEmail } from '@/modules/demo/join';
import { escapeHtml } from '@/modules/notifications/email-template';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function page(title: string, text: string, status = 200): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head><body style="font-family:system-ui,sans-serif;background:#faf7f2;color:#1c1917;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px"><main style="max-width:480px;background:#fff;border:1px solid #e6dfd3;border-radius:20px;padding:28px"><h1 style="margin:0 0 8px;font-size:24px">${escapeHtml(title)}</h1><p style="margin:0;color:#5f574f">${escapeHtml(text)}</p></main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

export async function GET(request: Request): Promise<Response> {
  if (!demoMode()) return new Response('Not found', { status: 404 });
  const params = new URL(request.url).searchParams;
  const email = params.get('email')?.trim() ?? '';
  const about = params.get('about')?.trim() ?? '';
  const name = params.get('name')?.trim().slice(0, 80) || undefined;
  if (!EMAIL_PATTERN.test(email) || email.length > 320 || !about || about.length > 4000) {
    return page(
      'Almost there',
      'Open /join?email=EMAIL&name=NAME&about=DESCRIPTION with your person’s email and a description of them (URL-encoded). See /llms.txt.',
      400,
    );
  }
  try {
    const result = await joinByEmail({ email, name, description: about }, 'joined by link');
    return page(result.status === 'complete' ? 'Joined!' : 'One more thing', result.next);
  } catch (error) {
    log.error('demo.join_failed', { detail: { error } });
    return page('Something went wrong', 'Nothing was saved. Open the link again.', 500);
  }
}
