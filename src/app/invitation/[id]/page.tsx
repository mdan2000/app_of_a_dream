import { notFound } from 'next/navigation';
import { InvitationCard } from '@/components/invitation-card';
import { NotFound } from '@/lib/errors';
import { requireRole } from '@/lib/server-session';
import { services } from '@/stubs/register';

export const dynamic = 'force-dynamic';

/** S6 Invitation (plain skeleton). Only the invited participant sees it. */
export default async function InvitationPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole('participant');
  const { id } = await params;
  const app = services();
  const invitation = await app.tickets.getInvitation(id).catch((error: unknown) => {
    if (error instanceof NotFound) notFound();
    throw error;
  });
  if (invitation.participantId !== session.subjectId) notFound();
  const participant = await app.identity.getParticipant(session.subjectId);
  return <InvitationCard invitation={invitation} city={participant.city ?? ''} />;
}
