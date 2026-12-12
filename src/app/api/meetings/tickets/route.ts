/** C8 /api/meetings/tickets (U4 owns it; U1 ships the skeleton stub). Approver only. */
import { json, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const GET = withRequest(async (ctx) => {
  const app = services();
  app.identity.requireApprover(ctx.session);
  return json(await app.tickets.listPending());
});
