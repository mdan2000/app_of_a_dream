import { notFound } from 'next/navigation';
import { ControlRoom } from '@/components/demo/control-room';
import { requireRole } from '@/lib/server-session';
import { demoMode, demoPerson } from '@/modules/demo/config';
import { latestRun, listEvents } from '@/modules/demo/store';

export const dynamic = 'force-dynamic';

/** Demo control room (DEMO_MODE only, approver): start the story and watch the agents talk. */
export default async function DemoPage() {
  if (!demoMode()) notFound();
  await requireRole('approver');
  const person = demoPerson();
  const run = await latestRun();
  const initial = run
    ? {
        run: { runId: run.runId, step: run.step, round: run.data.round },
        events: await listEvents(run.runId),
      }
    : { run: null, events: [] };
  return <ControlRoom personName={person?.name ?? 'the person'} initial={initial} />;
}
