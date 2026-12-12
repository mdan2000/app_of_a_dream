/** Demo only: reset the demo data and start a new run. Approver only. */
import { json, withRequest } from '@/lib/http';
import { demoMode } from '@/modules/demo/config';
import { resetAndStart } from '@/modules/demo/reset';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export const POST = withRequest(async (ctx) => {
  if (!demoMode()) return json({ error: 'not_found' }, { status: 404 });
  services().identity.requireApprover(ctx.session);
  const run = await resetAndStart();
  return json({ runId: run.runId });
});
