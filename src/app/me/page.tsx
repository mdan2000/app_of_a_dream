import { requireRole } from '@/lib/server-session';
import { ChannelPicker } from '@/slots/me/channel';
import { ProfileSummary } from '@/slots/me/profile';
import { StatusCard } from '@/slots/me/status-card';
import { services } from '@/stubs/register';

export const dynamic = 'force-dynamic';

/** S5 Waiting. Slots (C10): statusCard (U1), profile (U2), channel (U2). */
export default async function MePage() {
  const session = await requireRole('participant');
  const app = services();
  const [participant, status] = await Promise.all([
    app.identity.getParticipant(session.subjectId),
    app.status.getStatus(session.subjectId),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="sr-only">{participant.name}</h1>
      <StatusCard initialStatus={status} />
      <ProfileSummary participant={participant} />
      <ChannelPicker participant={participant} />
    </div>
  );
}
