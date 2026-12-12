/**
 * SKELETON STUB (W3 step 1) — the S3 profile stub saves answers here. U2 replaces it with
 * /api/chat/messages and /api/me/profile.
 */
import { json, parseBody, requireParticipantId, withRequest } from '@/lib/http';
import { profilePatchSchema } from '@/lib/schemas';
import { isProfileComplete, profileProgress } from '@/modules/identity/rules';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
// The profile that completes a city's sixth waiting person runs the U3 round inline
// (profile.completed), which may use Claude for up to the 60 s round budget (AC4.2.6).
export const maxDuration = 60;

export const PATCH = withRequest(async (ctx) => {
  const participantId = requireParticipantId(ctx);
  const patch = await parseBody(ctx.request, profilePatchSchema);
  const participant = await services().identity.updateProfile({
    participantId,
    patch,
    source: 'chat',
  });
  return json({
    participant,
    progress: { done: profileProgress(participant), of: 5 },
    complete: isProfileComplete(participant),
  });
});
