/** POST /api/meetings/{ticketId}/time {slot} (meetings plan step 5). Approver only. */
import { json, parseBody, withRequest } from '@/lib/http';
import { meetingTimeSchema } from '@/lib/schemas';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const maxDuration = 10;

export const POST = withRequest<{ params: Promise<{ ticketId: string }> }>(
  async (ctx, { params }) => {
    const app = services();
    app.identity.requireApprover(ctx.session);
    const { ticketId } = await params;
    const { slot } = await parseBody(ctx.request, meetingTimeSchema);
    const status = await app.tickets.changeTime(ticketId, slot, { requestId: ctx.requestId });
    return json({ status });
  },
);
