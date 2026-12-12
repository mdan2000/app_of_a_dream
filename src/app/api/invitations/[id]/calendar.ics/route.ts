/** GET /api/invitations/{id}/calendar.ics (meetings plan step 1): the invited participant only. */
import { NotFound } from '@/lib/errors';
import { requireParticipantId, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const GET = withRequest<{ params: Promise<{ id: string }> }>(async (ctx, { params }) => {
  const participantId = requireParticipantId(ctx);
  const { id } = await params;
  const app = services();
  const invitation = await app.tickets.getInvitation(id);
  // Another participant's invitation looks the same as a missing one.
  if (invitation.participantId !== participantId) throw new NotFound('Invitation not found');
  return new Response(app.tickets.calendarFile(invitation), {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'attachment; filename="meeting.ics"',
      'cache-control': 'no-store',
    },
  });
});
