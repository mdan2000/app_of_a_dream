import { requireRole, signInAgainIfMissing } from '@/lib/server-session';
import { ChannelPicker } from '@/slots/me/channel';
import { ProfileSummary } from '@/slots/me/profile';
import { services } from '@/stubs/register';

export const dynamic = 'force-dynamic';

/** "My profile": what we learned about the person (U2) and their invitation channel (U2). */
export default async function MyProfilePage() {
  const session = await requireRole('participant');
  const app = services();
  const [participant, estimatedFields] = await Promise.all([
    app.identity.getParticipant(session.subjectId).catch(signInAgainIfMissing),
    // U6: fields estimated for the person's agent; the page still renders if this read fails.
    app.agentGateway.estimatedFields(session.subjectId).catch(() => []),
  ]);
  return (
    <div className="space-y-4">
      <ProfileSummary participant={participant} estimatedFields={estimatedFields} />
      <ChannelPicker participant={participant} />
    </div>
  );
}
