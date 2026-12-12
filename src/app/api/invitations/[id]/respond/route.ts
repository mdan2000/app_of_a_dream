/** C8 POST /api/invitations/{id}/respond (U4): "I'll be there" (yes) or "Can't go" (no). */
import { z } from 'zod';
import { json, parseBody, requireParticipantId, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const maxDuration = 10;

const respondSchema = z.object({ response: z.enum(['yes', 'no']) });

export const POST = withRequest<{ params: Promise<{ id: string }> }>(async (ctx, { params }) => {
  const participantId = requireParticipantId(ctx);
  const { id } = await params;
  const { response } = await parseBody(ctx.request, respondSchema);
  const result = await services().tickets.respond(id, participantId, response, {
    requestId: ctx.requestId,
  });
  return json(result);
});
