import { saveTurn } from '@/modules/profile-agent/chat/history';
/** C8 — POST /api/chat/messages (U2, S3). */
import { z } from 'zod';
import { json, parseBody, requireParticipantId, withRequest } from '@/lib/http';
import { LANG_COOKIE, parseLang } from '@/lib/i18n';
import { log } from '@/lib/log';
import { chatService, ChatModelError } from '@/modules/profile-agent/chat';
import { PHRASES } from '@/modules/profile-agent/chat/phrases';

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
    const result = await chatService().handleMessage({ participantId, text, lang });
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
