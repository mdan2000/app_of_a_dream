import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { ControlRoom } from '@/components/demo/control-room';
import {
  DEMO_COOKIE,
  demoKeyMatches,
  demoMode,
  demoPerson,
  emailSetup,
} from '@/modules/demo/config';
import { latestRun, listEvents } from '@/modules/demo/store';

export const dynamic = 'force-dynamic';

/** Demo control room (DEMO_MODE only, team only: the browser must hold the demo key, set by /demo/enter): start the story and watch the agents talk. */
export default async function DemoPage() {
  const jar = await cookies();
  if (!demoMode() || !demoKeyMatches(jar.get(DEMO_COOKIE)?.value)) notFound();
  const person = demoPerson();
  const run = await latestRun();
  const initial = run
    ? {
        run: { runId: run.runId, step: run.step, round: run.data.round },
        events: await listEvents(run.runId),
      }
    : { run: null, events: [] };
  return (
    <ControlRoom personName={person?.name ?? 'the person'} initial={initial} email={emailSetup()} />
  );
}
