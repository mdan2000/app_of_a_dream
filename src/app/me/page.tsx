import { AgentBrief } from '@/components/agent-guide';
import { log } from '@/lib/log';
import { demoMode } from '@/modules/demo/config';
import { pageOrigin } from '@/modules/demo/page-origin';
import { agentBrief } from '@/modules/demo/join';
import { requireRole, signInAgainIfMissing } from '@/lib/server-session';
import { AvailabilitySwitch } from '@/slots/me/availability';
import { MyMeetings } from '@/slots/me/my-meetings';
import { StatusCard } from '@/slots/me/status-card';
import { services } from '@/stubs/register';

export const dynamic = 'force-dynamic';

/**
 * S5 "My meetings": the status card (U1), the Looking / Taking a break switch and the list of
 * the person's meetings (U4). The profile and invitation channel live on /me/profile.
 */
export default async function MePage() {
  const session = await requireRole('participant');
  const app = services();
  // First, so a cookie for a participant who no longer exists goes back to S1.
  const participant = await app.identity
    .getParticipant(session.subjectId)
    .catch(signInAgainIfMissing);
  const [status, meetings] = await Promise.all([
    app.status.getStatus(session.subjectId),
    // The page still renders if the meetings read fails; the section says it could not load.
    app.tickets.myMeetings(session.subjectId).catch((error: unknown) => {
      log.error('meetings.my_meetings_failed', {
        participantId: session.subjectId,
        detail: { error },
      });
      return null;
    }),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="sr-only">{participant.name}</h1>
      {demoMode() && <AgentBrief text={agentBrief(await pageOrigin(), participant.email)} />}
      <StatusCard initialStatus={status} />
      <AvailabilitySwitch initialPaused={participant.pausedAt !== null} />
      <MyMeetings initialMeetings={meetings} />
    </div>
  );
}
