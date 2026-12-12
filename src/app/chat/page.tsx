import { PageTitle } from '@/components/page-title';
import { ChatPanel } from '@/components/profile-chat/chat-panel';
import { requireRole } from '@/lib/server-session';
import { isProfileComplete, profileProgress } from '@/modules/identity/rules';
import { services } from '@/stubs/register';

export const dynamic = 'force-dynamic';

/** S3 Chat with our agent (U2): resumes from the saved profile. */
export default async function ChatPage() {
  const session = await requireRole('participant');
  const participant = await services().identity.getParticipant(session.subjectId);
  return (
    <>
      <PageTitle k="chat.title" />
      <ChatPanel
        initialDone={profileProgress(participant)}
        initialComplete={isProfileComplete(participant)}
        initialOutOfArea={participant.city === 'Other'}
      />
    </>
  );
}
