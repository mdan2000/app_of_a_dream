import { json, requireParticipantId, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

/** C8 /api/me/status (U1): merged status for the signed-in participant (W4). */
export const GET = withRequest(async (ctx) => {
  const participantId = requireParticipantId(ctx);
  return json(await services().status.getStatus(participantId));
});
