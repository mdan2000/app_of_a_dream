/** Demo only: reset the demo data and start a new run. Team only: needs the demo key cookie. */
import { json, withRequest } from '@/lib/http';
import { readCookie } from '@/lib/session';
import { DEMO_COOKIE, demoKeyMatches, demoMode } from '@/modules/demo/config';
import { resetAndStart } from '@/modules/demo/reset';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const POST = withRequest(async (ctx) => {
  if (!demoMode() || !demoKeyMatches(readCookie(ctx.request.headers.get('cookie'), DEMO_COOKIE))) {
    return json({ error: 'not_found' }, { status: 404 });
  }
  const run = await resetAndStart();
  return json({ runId: run.runId });
});
