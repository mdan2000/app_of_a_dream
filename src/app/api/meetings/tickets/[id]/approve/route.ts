/** C8 approve (U4 owns it; U1 ships the skeleton stub). Approver only (BR1.6). */
import { json, parseBody, withRequest } from '@/lib/http';
import { approveSchema } from '@/lib/schemas';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const maxDuration = 10;

export const POST = withRequest<{ params: Promise<{ id: string }> }>(async (ctx, { params }) => {
  const app = services();
  app.identity.requireApprover(ctx.session);
  const { id } = await params;
  const { venueId } = await parseBody(ctx.request, approveSchema);
  const { status, removed } = await app.tickets.approveMeeting(id, venueId, {
    requestId: ctx.requestId,
  });
  // Meetings plan step 6: name the members left out because of their other meetings.
  return json(removed.length > 0 ? { status, removed } : { status });
});
