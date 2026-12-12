/** GET /api/meetings?scope=upcoming|current|past (meetings plan step 3). Approver only. */
import { ValidationError } from '@/lib/errors';
import { json, withRequest } from '@/lib/http';
import { meetingScopeSchema } from '@/lib/schemas';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const GET = withRequest(async (ctx) => {
  const app = services();
  app.identity.requireApprover(ctx.session);
  const query = meetingScopeSchema.safeParse({
    scope: new URL(ctx.request.url).searchParams.get('scope') ?? undefined,
  });
  if (!query.success) throw new ValidationError('scope', query.error.issues[0]!.message);
  return json(await app.tickets.listMeetings(query.data.scope));
});
