/** C8 POST /api/matching/rounds (U3): "Run a round now" for one city (AC4.1.3). Approver only. */
import { json, parseBody, withRequest } from '@/lib/http';
import { matchingRoundSchema } from '@/lib/schemas';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
// A round may use Claude for up to the 60 s round budget (AC4.2.6).
export const maxDuration = 60;

export const POST = withRequest(async (ctx) => {
  const app = services();
  app.identity.requireApprover(ctx.session);
  const { city } = await parseBody(ctx.request, matchingRoundSchema);
  const result = await app.matching.runRound(city, 'manual', { requestId: ctx.requestId });
  if (!result) return json({ error: 'round_running' }, { status: 409 });
  return json({ roundId: result.roundId });
});
