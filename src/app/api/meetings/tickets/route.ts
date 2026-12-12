/** C8 /api/meetings/tickets (U4 owns it; U1 ships the skeleton stub). Approver only. */
import { json, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const GET = withRequest(async (ctx) => {
  const app = services();
  app.identity.requireApprover(ctx.session);
  // S7: meetings waiting for approval first, then approved ones with their attendance.
  const [pending, approved] = await Promise.all([
    app.tickets.listPending(),
    app.tickets.listApproved(),
  ]);
  return json([...pending, ...approved]);
});
