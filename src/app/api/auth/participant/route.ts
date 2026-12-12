import { json, parseBody, withRequest } from '@/lib/http';
import { log } from '@/lib/log';
import { participantSignInSchema } from '@/lib/schemas';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const maxDuration = 10;

/** W1 / US1.1: create or resume a participant, set the session, answer the next route. */
export const POST = withRequest(async (ctx) => {
  const input = await parseBody(ctx.request, participantSignInSchema);
  const { identity } = services();
  const participant = await identity.signInParticipant(input);
  const next = await identity.routeFor(participant);
  log.info('participant.signed_in', {
    requestId: ctx.requestId,
    participantId: participant.participantId,
    role: 'participant',
  });
  return json(
    { participantId: participant.participantId, next },
    { headers: { 'set-cookie': ctx.startSession(participant.participantId, 'participant') } },
  );
});
