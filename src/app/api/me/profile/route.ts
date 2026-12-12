import { json, parseBody, requireParticipantId, withRequest } from '@/lib/http';
import { profilePatchSchema } from '@/lib/schemas';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// 60 s: a change that completes the profile may start a matching round after the response.
export const maxDuration = 60;
const editSchema = profilePatchSchema.refine((p) => Object.keys(p).length > 0);

export const GET = withRequest(async (ctx) => {
  const id = requireParticipantId(ctx);
  return json(
    { participant: await services().identity.getParticipant(id) },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
});
export const PATCH = withRequest(async (ctx) => {
  const participantId = requireParticipantId(ctx);
  const patch = await parseBody(ctx.request, editSchema);
  const participant = await services().identity.updateProfile({
    participantId,
    patch,
    source: 'edit',
  });
  return json({ participant });
});
