/** C8 /api/invitations/{id} (U4 owns it; U1 ships the plain skeleton). Owner only. */
import { NotFound } from '@/lib/errors';
import { json, requireParticipantId, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const GET = withRequest<{ params: Promise<{ id: string }> }>(async (ctx, { params }) => {
  const participantId = requireParticipantId(ctx);
  const { id } = await params;
  const invitation = await services().tickets.getInvitation(id);
  // Another participant's invitation looks the same as a missing one.
  if (invitation.participantId !== participantId) throw new NotFound('Invitation not found');
  return json(invitation);
});
