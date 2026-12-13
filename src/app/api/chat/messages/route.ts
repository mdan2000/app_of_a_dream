import { saveTurn } from '@/modules/profile-agent/chat/history';
/** C8 — POST /api/chat/messages (U2, S3). */
import { z } from 'zod';
import { json, parseBody, requireParticipantId, withRequest } from '@/lib/http';
import { LANG_COOKIE, parseLang } from '@/lib/i18n';
import { log } from '@/lib/log';
import { chatService, ChatModelError } from '@/modules/profile-agent/chat';
import { PHRASES } from '@/modules/profile-agent/chat/phrases';
import { demoMode } from '@/modules/demo/config';
import { completeWithEstimates } from '@/modules/demo/complete';
import { agentBrief } from '@/modules/demo/join';
import { publicOrigin } from '@/modules/demo/origin';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
// 60 s: a turn that completes the profile may start a matching round after the response.
export const maxDuration = 60;

const bodySchema = z.object({
  text: z.string({ error: 'Write a message' }).trim().min(1, 'Write a message').max(2000),
});

function langOf(request: Request) {
  const match = request.headers
    .get('cookie')
    ?.match(new RegExp(`(?:^|;\\s*)${LANG_COOKIE}=([^;]*)`));
  return parseLang(match?.[1]);
}

export const POST = withRequest(async (ctx) => {
  const participantId = requireParticipantId(ctx);
  const { text } = await parseBody(ctx.request, bodySchema);
  const lang = langOf(ctx.request);
  try {
    let result = await chatService().handleMessage({ participantId, text, lang });
    // Demo mode: never ask the person (or their agent) more; DEGE estimates the rest.
    if (demoMode() && !result.complete) {
      await completeWithEstimates(participantId);
      result = {
        ...result,
        reply:
          lang === 'es'
            ? 'Gracias, con esto basta: DEGE ha estimado el resto de tu perfil. Ya está todo listo; DEGE te escribirá cuando encuentre tu grupo.'
            : "Thanks, that's enough: DEGE estimated the rest of your profile. You're all set; DEGE will write when it finds your group.",
        progress: { done: 5, of: 5 },
        complete: true,
      };
    }
    // Demo mode: an agent chatting for its person learns here how to keep going on its own.
    if (demoMode() && result.complete) {
      const person = await services().identity.getParticipant(participantId);
      result = {
        ...result,
        reply: `${result.reply}\n\n${agentBrief(publicOrigin(ctx.request), person.email)}`,
      };
    }
    await saveTurn(participantId, text, result);
    return json(result);
  } catch (error) {
    if (error instanceof ChatModelError) {
      log.warn('chat.model_failed', { requestId: ctx.requestId, detail: { kind: error.kind } });
      return json({ error: 'model_unavailable', message: PHRASES[lang].error }, { status: 504 });
    }
    throw error;
  }
});
