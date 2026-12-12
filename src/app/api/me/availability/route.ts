/**
 * Fairness plan step 8: the person's own "Looking for meetings / Taking a break" switch (S5).
 * Participant session only, same origin (withRequest), the id from the session, never the body.
 */
import { z } from 'zod';
import { json, parseBody, requireParticipantId, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;
const availabilitySchema = z.object({ paused: z.boolean() }).strict();

export const PATCH = withRequest(async (ctx) => {
  const participantId = requireParticipantId(ctx);
  const { paused } = await parseBody(ctx.request, availabilitySchema);
  const participant = await services().identity.setPaused(participantId, paused);
  return json({ paused: participant.pausedAt !== null });
});
