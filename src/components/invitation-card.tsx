'use client';

/**
 * S6 invitation (U4, meetings plan steps 1-2): time, place, host, price, length and why we
 * matched you; "I'll be there" / "Can't go", and until the meeting starts the answer can change
 * ("Cancel my place" asks first). Never shows the other members.
 */
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { MessageKey } from '@/lib/i18n';
import type {
  InvitationAnswer,
  InvitationView,
  RefusedReason,
  RespondResult,
} from '@/modules/meetings/types';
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

const REFUSED: Record<RefusedReason, MessageKey> = {
  started: 'invitation.started',
  removed: 'invitation.refused.removed',
  limit: 'invitation.refused.limit',
  overlap: 'invitation.refused.overlap',
};

export function InvitationCard({ invitation }: { invitation: InvitationView }) {
  const { lang, t } = useI18n();
  const [response, setResponse] = useState(invitation.response);
  const [cancelled, setCancelled] = useState(invitation.cancelled);
  const [updated, setUpdated] = useState(invitation.updated);
  const [refusal, setRefusal] = useState<RefusedReason | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const phase = phaseOf(response, cancelled);
  const started = invitation.started || refusal === 'started';

  async function answer(next: InvitationAnswer) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    setRefusal(null);
    try {
      const res = await fetch(
        `/api/invitations/${encodeURIComponent(invitation.invitationId)}/respond`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ response: next }),
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const result = (await res.json()) as RespondResult;
      // Show the answer the server says stands (another tab may have changed it).
      setResponse(result.response);
      setCancelled(result.meetingCancelled || result.outcome === 'cancelled');
      if (result.outcome === 'refused') setRefusal(result.reason ?? 'started');
      else setUpdated(false);
      setConfirming(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const alerts = (
    <>
      {refusal && refusal !== 'started' && (
        <p role="alert" className="text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          {t(REFUSED[refusal])}
        </p>
      )}
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          {t('invitation.error')}
        </p>
      )}
    </>
  );

  if (invitation.removed || refusal === 'removed') {
    return (
      <p role="status" aria-live="polite" className="mt-4">
        {t('invitation.removed')}
      </p>
    );
  }

  if (phase === 'declined') {
    return (
      <div className="mt-4 space-y-3" aria-live="polite">
        <p role="status">{t('invitation.declined')}</p>
        {!cancelled && !started && (
          <Button
            data-testid="invitation-rejoin"
            onClick={() => void answer('yes')}
            disabled={busy}
            aria-busy={busy}
          >
            {t('invitation.accept')}
          </Button>
        )}
        {started && <p>{t('invitation.started')}</p>}
        {alerts}
      </div>
    );
  }

  const when = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
  }).format(new Date(invitation.slotDateTime));

  return (
    <>
      <h1 className="text-2xl font-semibold">{t('invitation.title')}</h1>
      {updated && phase !== 'cancelled' && (
        <p role="status" data-testid="invitation-updated" className="mt-2 font-medium">
          {t('invitation.updated')}
        </p>
      )}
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
        <div>
          <h2 className="text-sm text-muted-foreground">{t('invitation.why')}</h2>
          <p data-testid="invitation-reason">{invitation.reason}</p>
        </div>
        <div className="flex flex-wrap gap-6">
          <div>
            <h2 className="text-sm text-muted-foreground">{t('invitation.price')}</h2>
            <p data-testid="invitation-price">
              {invitation.pricePerPerson === 0
                ? t('invitation.free')
                : t('invitation.pricePerPerson', { price: invitation.pricePerPerson })}
            </p>
          </div>
          <div>
            <h2 className="text-sm text-muted-foreground">{t('invitation.length')}</h2>
            <p data-testid="invitation-duration">
              {t('invitation.hours', { hours: invitation.durationMin / 60 })}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <a
            href={invitation.mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="invitation-map"
            className="underline"
          >
            {t('invitation.map')}
          </a>
          <a
            href={`/api/invitations/${encodeURIComponent(invitation.invitationId)}/calendar.ics`}
            data-testid="invitation-calendar"
            className="underline"
          >
            {t('invitation.calendar')}
          </a>
        </div>
      </Card>

      {phase === 'cancelled' ? (
        <p role="status" aria-live="polite" className="mt-4">
          {t('invitation.cancelled')}
        </p>
      ) : started ? (
        <div className="mt-4 space-y-2" aria-live="polite">
          {phase === 'accepted' && (
            <p data-testid="invitation-going" className="font-semibold">
              {t('invitation.going')}
            </p>
          )}
          <p role="status">{t('invitation.started')}</p>
        </div>
      ) : phase === 'accepted' ? (
        <div className="mt-4 space-y-3" aria-live="polite">
          <p data-testid="invitation-going" className="font-semibold">
            {t('invitation.going')}
          </p>
          <p role="status">{t('invitation.accepted')}</p>
          <div className="flex flex-wrap gap-2">
            {updated && (
              <Button
                data-testid="invitation-reconfirm"
                onClick={() => void answer('yes')}
                disabled={busy}
              >
                {t('invitation.accept')}
              </Button>
            )}
            {!confirming && (
              <Button
                variant="outline"
                data-testid="invitation-cancel-place"
                onClick={() => setConfirming(true)}
                disabled={busy}
              >
                {t('invitation.cancelPlace')}
              </Button>
            )}
          </div>
          {confirming && (
            <ConfirmDialog
              title={t('invitation.cancelPlaceTitle')}
              body={t('invitation.cancelPlaceBody')}
              confirmLabel={t('invitation.cancelPlaceConfirm')}
              cancelLabel={t('invitation.keepPlace')}
              busy={busy}
              onConfirm={() => void answer('no')}
              onCancel={() => setConfirming(false)}
            />
          )}
          {alerts}
        </div>
      ) : (
        <div className="mt-4 space-y-3" aria-live="polite">
          <div className="flex flex-wrap gap-2">
            <Button
              data-testid="invitation-accept"
              onClick={() => void answer('yes')}
              disabled={busy}
            >
              {t('invitation.accept')}
            </Button>
            <Button
              variant="outline"
              data-testid="invitation-decline"
              onClick={() => void answer('no')}
              disabled={busy}
            >
              {t('invitation.decline')}
            </Button>
          </div>
          {alerts}
        </div>
      )}
    </>
  );
}
