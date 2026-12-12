/** C8 GET /api/matching/coverage (U3): per-city coverage of the last round (FR6.8). Approver only. */
import { json, withRequest } from '@/lib/http';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const GET = withRequest(async (ctx) => {
  const app = services();
  app.identity.requireApprover(ctx.session);
  return json(await app.matching.coverage());
});
