/** POST /api/meetings/{ticketId}/cancel (meetings plan step 4). Approver only, idempotent. */
import { json, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const maxDuration = 10;

export const POST = withRequest<{ params: Promise<{ ticketId: string }> }>(
  async (ctx, { params }) => {
    const app = services();
    app.identity.requireApprover(ctx.session);
    const { ticketId } = await params;
    const status = await app.tickets.cancelMeeting(ticketId, { requestId: ctx.requestId });
    return json({ status });
  },
);
