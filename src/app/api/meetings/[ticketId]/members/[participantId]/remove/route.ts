/** POST /api/meetings/{ticketId}/members/{participantId}/remove (meetings plan step 5). */
import { json, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const maxDuration = 10;

export const POST = withRequest<{ params: Promise<{ ticketId: string; participantId: string }> }>(
  async (ctx, { params }) => {
    const app = services();
    app.identity.requireApprover(ctx.session);
    const { ticketId, participantId } = await params;
    const result = await app.tickets.removeMember(ticketId, participantId, {
      requestId: ctx.requestId,
    });
    return json(result);
  },
);
