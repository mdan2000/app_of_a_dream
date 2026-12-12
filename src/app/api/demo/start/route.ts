/** Demo only: reset the demo data and start a new run. Open on the demo site: no sign-in. */
import { json, withRequest } from '@/lib/http';
import { demoMode } from '@/modules/demo/config';
import { resetAndStart } from '@/modules/demo/reset';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const POST = withRequest(async () => {
  if (!demoMode()) return json({ error: 'not_found' }, { status: 404 });
  const run = await resetAndStart();
  return json({ runId: run.runId });
});
