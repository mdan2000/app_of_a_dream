import { PageTitle } from '@/components/page-title';
import { ProfileStub } from '@/components/profile-stub';
import { requireRole } from '@/lib/server-session';
import { profileProgress } from '@/modules/identity/rules';
import { services } from '@/stubs/register';

export const dynamic = 'force-dynamic';

/** S3 Chat with our agent — SKELETON STUB (5 fixed questions). U2 replaces it in place. */
export default async function ChatPage() {
  const session = await requireRole('participant');
  const participant = await services().identity.getParticipant(session.subjectId);
  return (
    <>
      <PageTitle k="chat.title" />
      <ProfileStub initialDone={profileProgress(participant)} />
    </>
  );
}
