/** POST /api/meetings/{ticketId}/venue {venueId} (meetings plan step 5). Approver only. */
import { json, parseBody, withRequest } from '@/lib/http';
import { approveSchema } from '@/lib/schemas';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const maxDuration = 10;

export const POST = withRequest<{ params: Promise<{ ticketId: string }> }>(
  async (ctx, { params }) => {
    const app = services();
    app.identity.requireApprover(ctx.session);
    const { ticketId } = await params;
    const { venueId } = await parseBody(ctx.request, approveSchema);
    const status = await app.tickets.changeVenue(ticketId, venueId, { requestId: ctx.requestId });
    return json({ status });
  },
);
