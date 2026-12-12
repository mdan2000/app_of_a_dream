/**
 * Demo only: an answer link from DEGE's email. The person clicks it, or their agent follows it
 * after reading the email. The signed token names the run, the invitation, the answer and the
 * email round; it records the answer and shows a one-line confirmation.
 */
import { runtimeConfig } from '@/lib/config';
import { log } from '@/lib/log';
import { verifyAnswer } from '@/modules/demo/answer-links';
import { demoMode } from '@/modules/demo/config';
import { addEvent, latestRun, recordAnswer } from '@/modules/demo/store';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function page(title: string, text: string, status = 200): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;background:#faf7f2;color:#1c1917;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px"><main style="max-width:420px;background:#fff;border:1px solid #e6dfd3;border-radius:20px;padding:28px"><h1 style="margin:0 0 8px;font-size:24px">${title}</h1><p style="margin:0;color:#5f574f">${text}</p></main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!demoMode()) return new Response('Not found', { status: 404 });
  const { token } = await params;
  const claim = verifyAnswer(token, runtimeConfig().sessionSecret);
  if (!claim) return page('Link not valid', 'This answer link is broken or was changed.', 400);
  const run = await latestRun();
  if (!run || run.runId !== claim.runId) {
    return page(
      'This demo has ended',
      'A newer demo run has started; this link belongs to an old one.',
      410,
    );
  }
  if (run.data.answers?.[String(claim.round)]?.[claim.participantId]) {
    return page('Already answered', 'Your answer to this email is already recorded. Thank you!');
  }
  try {
    const app = services();
    const person = await app.identity.getParticipant(claim.participantId);
    await app.tickets.respond(claim.invitationId, claim.participantId, claim.answer);
    await recordAnswer(run.runId, claim.round, claim.participantId, claim.answer);
    await addEvent(run.runId, {
      actor: `agent:${person.name}`,
      kind: claim.answer,
      title: `${person.name}'s agent → DEGE: ${claim.answer === 'yes' ? "I'm in" : "can't go"} (answered the email)`,
    });
    return claim.answer === 'yes'
      ? page("You're in!", "DEGE has your answer. You'll get an email if anything changes.")
      : page(
          'Got it',
          "DEGE has your answer and will tell the group. We'll find you another meeting.",
        );
  } catch (error) {
    log.error('demo.answer_failed', { detail: { error } });
    return page('Something went wrong', 'Your answer could not be saved. Try the link again.', 500);
  }
}
