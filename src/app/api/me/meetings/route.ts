/** GET /api/me/meetings (my-meetings plan step 3): the signed-in participant's own meetings. */
import { json, requireParticipantId, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const GET = withRequest(async (ctx) => {
  const participantId = requireParticipantId(ctx);
  return json(await services().tickets.myMeetings(participantId));
});
