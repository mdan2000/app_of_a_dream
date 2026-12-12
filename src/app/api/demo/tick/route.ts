/** Demo only: advance the run by one step (POST) and read the run and its timeline (both). */
import { json, withRequest } from '@/lib/http';
import { demoMode } from '@/modules/demo/config';
import { tick } from '@/modules/demo/driver';
import { latestRun, listEvents, type Run } from '@/modules/demo/store';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function view(run: Run | null): Promise<Response> {
  if (!run) return json({ run: null, events: [] });
  return json({
    run: { runId: run.runId, step: run.step, round: run.data.round },
    events: await listEvents(run.runId),
  });
}

export const GET = withRequest(async (ctx) => {
  if (!demoMode()) return json({ error: 'not_found' }, { status: 404 });
  services().identity.requireApprover(ctx.session);
  return view(await latestRun());
});

export const POST = withRequest(async (ctx) => {
  if (!demoMode()) return json({ error: 'not_found' }, { status: 404 });
  services().identity.requireApprover(ctx.session);
  return view(await tick());
});
