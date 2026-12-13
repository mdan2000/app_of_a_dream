import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { escapeHtml } from '@/modules/notifications/email-template';
import { latestRun } from '@/modules/demo/store';
import { setupMessage, signupMessage } from '@/modules/demo/instinct-draft';
import { publicOrigin } from '@/modules/demo/origin';
import { readCookie } from '@/lib/session';
import { demoMode, rehearsal, demoKeyMatches, DEMO_COOKIE } from '@/modules/demo/config';
import { looksLikeAgent, noteGuideRead } from '@/modules/demo/join';

export async function GET(request: Request) {
  if (!demoMode()) return new Response(null, { status: 404 });

  const agent = request.headers.get('user-agent');
  if (looksLikeAgent(agent)) await noteGuideRead('home page', agent).catch(() => undefined);

  let html = await readFile(join(process.cwd(), 'src/app/traced/index.html'), 'utf8');
  const origin = publicOrigin(request);
  const local = /^(localhost|127\.0\.0\.1):3055$/.test(request.headers.get('host') ?? '');
  const privateView =
    local && rehearsal() && demoKeyMatches(readCookie(request.headers.get('cookie'), DEMO_COOKIE));
  const run = privateView ? await latestRun() : null;
  if (run?.step === 'await_profile') {
    const direct = !!run.data.directMcp;
    const template = await readFile(join(process.cwd(), 'scripts/instinct/brief.txt'), 'utf8');
    const brief = setupMessage(template, origin, run.runId, direct);
    html = html.replace(
      '<textarea id="message"',
      () =>
        '<button type="button" id="setup" data-brief="' +
        escapeHtml(brief) +
        '">Copy private setup first</button><textarea data-signup="' +
        escapeHtml(signupMessage(origin, run.runId, direct)) +
        '" id="message"',
    );
  }
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      Vary: 'Cookie, Host',
    },
  });
}
