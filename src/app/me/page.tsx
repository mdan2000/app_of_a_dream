import { log } from '@/lib/log';
import { requireRole } from '@/lib/server-session';
import { AvailabilitySwitch } from '@/slots/me/availability';
import { ChannelPicker } from '@/slots/me/channel';
import { MyMeetings } from '@/slots/me/my-meetings';
import { ProfileSummary } from '@/slots/me/profile';
import { StatusCard } from '@/slots/me/status-card';
import { services } from '@/stubs/register';

export const dynamic = 'force-dynamic';

/**
 * S5 Waiting. Slots (C10): statusCard (U1), profile (U2), channel (U2); "My meetings" (U4,
 * my-meetings plan step 3) sits under the status card.
 */
export default async function MePage() {
  const session = await requireRole('participant');
  const app = services();
  const [participant, status, estimatedFields, meetings] = await Promise.all([
    app.identity.getParticipant(session.subjectId),
    app.status.getStatus(session.subjectId),
    // U6: fields estimated for the person's agent; S5 still renders if this read fails.
    app.agentGateway.estimatedFields(session.subjectId).catch(() => []),
    // S5 still renders if the meetings read fails; the section says it could not load.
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
      <StatusCard initialStatus={status} />
      <AvailabilitySwitch initialPaused={participant.pausedAt !== null} />
      <section id="meetings" className="scroll-mt-4">
        <MyMeetings initialMeetings={meetings} />
      </section>
      <section id="profile" className="scroll-mt-4 space-y-4">
        <ProfileSummary participant={participant} estimatedFields={estimatedFields} />
        <ChannelPicker participant={participant} />
      </section>
    </div>
  );
}
