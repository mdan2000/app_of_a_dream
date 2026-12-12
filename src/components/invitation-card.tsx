'use client';

/** S6 invitation (U4): time, place and host only, plus "I'll be there" / "Can't go". */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { InvitationAnswer, InvitationView, RespondResult } from '@/modules/meetings/types';
import { useI18n } from './i18n-provider';

type Phase = 'open' | 'accepted' | 'declined' | 'cancelled';

/**
 * Someone who said no keeps the thank-you, even if their leaving cancelled the meeting. Otherwise
 * a cancelled meeting wins over an earlier yes (another tab may have accepted before it fell
 * through).
 */
function phaseOf(response: InvitationAnswer | null, cancelled: boolean): Phase {
  if (response === 'no') return 'declined';
  if (cancelled) return 'cancelled';
  return response === 'yes' ? 'accepted' : 'open';
}

export function InvitationCard({ invitation }: { invitation: InvitationView }) {
  const { lang, t } = useI18n();
  const [phase, setPhase] = useState<Phase>(() =>
    phaseOf(invitation.response, invitation.cancelled),
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function answer(response: InvitationAnswer) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch(
        `/api/invitations/${encodeURIComponent(invitation.invitationId)}/respond`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ response }),
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const result = (await res.json()) as RespondResult;
      // The first answer is final, so show the one the server says stands.
      setPhase(phaseOf(result.response, result.meetingCancelled || result.outcome === 'cancelled'));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const when = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
  }).format(new Date(invitation.slotDateTime));

  if (phase === 'declined') {
    return (
      <p role="status" aria-live="polite" className="mt-4">
        {t('invitation.declined')}
      </p>
    );
  }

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
            {invitation.venueName}, {invitation.address} ({invitation.city})
          </p>
        </div>
        <div>
          <h2 className="text-sm text-muted-foreground">{t('invitation.host')}</h2>
          <p data-testid="invitation-host">{invitation.hostName}</p>
        </div>
      </Card>

      {phase === 'cancelled' ? (
        <p role="status" aria-live="polite" className="mt-4">
          {t('invitation.cancelled')}
        </p>
      ) : phase === 'accepted' ? (
        <p role="status" aria-live="polite" className="mt-4">
          {t('invitation.accepted')}
        </p>
      ) : (
        <div className="mt-4 space-y-3" aria-live="polite">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void answer('yes')} disabled={busy}>
              {t('invitation.accept')}
            </Button>
            <Button variant="outline" onClick={() => void answer('no')} disabled={busy}>
              {t('invitation.decline')}
            </Button>
          </div>
          {failed && (
            <p role="alert" className="text-sm text-destructive">
              <span aria-hidden="true">⚠ </span>
              {t('invitation.error')}
            </p>
          )}
        </div>
      )}
    </>
  );
}
