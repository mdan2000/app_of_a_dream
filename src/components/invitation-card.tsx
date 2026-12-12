'use client';

/** S6 plain invitation (skeleton): time, venue and host only. U4 adds the responses. */
import { Card } from '@/components/ui/card';
import type { InvitationView } from '@/stubs/ticket-stub';
import { useI18n } from './i18n-provider';

export function InvitationCard({ invitation, city }: { invitation: InvitationView; city: string }) {
  const { lang, t } = useI18n();
  const when = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
  }).format(new Date(invitation.slotDateTime));
  return (
    <>
      <h1 className="text-2xl font-semibold">{t('invitation.title')}</h1>
      <Card className="mt-4 space-y-3">
        <div>
          <h2 className="text-sm text-muted-foreground">{t('invitation.when')}</h2>
          <p data-testid="invitation-when">{when}</p>
        </div>
        <div>
          <h2 className="text-sm text-muted-foreground">{t('invitation.where')}</h2>
          <p data-testid="invitation-where">
            {invitation.venueName}, {invitation.address} ({city})
          </p>
        </div>
        <div>
          <h2 className="text-sm text-muted-foreground">{t('invitation.host')}</h2>
          <p data-testid="invitation-host">{invitation.hostName}</p>
        </div>
      </Card>
    </>
  );
}
