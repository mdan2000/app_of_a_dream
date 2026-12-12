'use client';

/**
 * S6 invitation (U4, meetings plan steps 1-2): time, place, host, price, length and why we
 * matched you; "I'll be there" / "Can't go", and until the meeting starts the answer can change
 * ("Cancel my place" asks first). Never shows the other members.
 */
import { useState, type ReactNode } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  EuroIcon,
  ExternalIcon,
  PinIcon,
  SparklesIcon,
  UserIcon,
} from '@/components/ui/icons';
import { DateTile, PILL_LINK } from '@/slots/me/my-meetings';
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
      <p
        role="status"
        aria-live="polite"
        className="mt-4 rounded-2xl bg-muted px-5 py-4 font-medium"
      >
        {t('invitation.removed')}
      </p>
    );
  }

  if (phase === 'declined') {
    return (
      <div className="mt-4 space-y-4" aria-live="polite">
        <p role="status" className="rounded-2xl bg-muted px-5 py-4 font-medium">
          {t('invitation.declined')}
        </p>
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

  const date = new Date(invitation.slotDateTime);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
      ...options,
      timeZone: 'Europe/Madrid',
    }).format(date);

  return (
    <>
      <div className="flex items-center gap-4">
        <DateTile
          weekday={part({ weekday: 'short' })}
          day={part({ day: 'numeric' })}
          month={part({ month: 'short' })}
          muted={phase === 'cancelled'}
        />
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight">{t('invitation.title')}</h1>
          <p className="mt-1 text-sm font-medium text-muted-foreground">
            {invitation.venueName} · {invitation.city}
          </p>
        </div>
      </div>
      {updated && phase !== 'cancelled' && (
        <p
          role="status"
          data-testid="invitation-updated"
          className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-sm font-semibold text-warning"
        >
          {t('invitation.updated')}
        </p>
      )}
      <Card className="mt-6 divide-y divide-border p-0">
        <Detail icon={<CalendarIcon />} label={t('invitation.when')}>
          <p data-testid="invitation-when" className="font-semibold">
            {when}
          </p>
        </Detail>
        <Detail icon={<PinIcon />} label={t('invitation.where')}>
          <p data-testid="invitation-where">
            {invitation.venueName}, {invitation.address} ({invitation.city})
          </p>
        </Detail>
        <Detail icon={<UserIcon />} label={t('invitation.host')}>
          <p data-testid="invitation-host">{invitation.hostName}</p>
        </Detail>
        <Detail icon={<SparklesIcon />} label={t('invitation.why')}>
          <p data-testid="invitation-reason" className="leading-relaxed">
            {invitation.reason}
          </p>
        </Detail>
        <div className="grid grid-cols-2 divide-x divide-border">
          <Detail icon={<EuroIcon />} label={t('invitation.price')}>
            <p data-testid="invitation-price">
              {invitation.pricePerPerson === 0
                ? t('invitation.free')
                : t('invitation.pricePerPerson', { price: invitation.pricePerPerson })}
            </p>
          </Detail>
          <Detail icon={<ClockIcon />} label={t('invitation.length')}>
            <p data-testid="invitation-duration">
              {t('invitation.hours', { hours: invitation.durationMin / 60 })}
            </p>
          </Detail>
        </div>
        <div className="flex flex-wrap gap-2 p-4 text-sm">
          <a
            href={invitation.mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="invitation-map"
            className={PILL_LINK}
          >
            <PinIcon className="size-4" />
            {t('invitation.map')}
            <ExternalIcon className="size-3.5" />
          </a>
          <a
            href={`/api/invitations/${encodeURIComponent(invitation.invitationId)}/calendar.ics`}
            data-testid="invitation-calendar"
            className={PILL_LINK}
          >
            <CalendarIcon className="size-4" />
            {t('invitation.calendar')}
          </a>
        </div>
      </Card>

      {phase === 'cancelled' ? (
        <p
          role="status"
          aria-live="polite"
          className="mt-4 rounded-2xl bg-destructive-soft px-5 py-4 font-semibold text-destructive"
        >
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
          <div className="flex items-center gap-3 rounded-2xl bg-success-soft px-5 py-4 text-success">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-success text-white">
              <CheckIcon className="size-5" />
            </span>
            <div>
              <p data-testid="invitation-going" className="font-bold">
                {t('invitation.going')}
              </p>
              <p role="status" className="text-sm">
                {t('invitation.accepted')}
              </p>
            </div>
          </div>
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
        <div className="mt-6 space-y-3" aria-live="polite">
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              data-testid="invitation-accept"
              onClick={() => void answer('yes')}
              disabled={busy}
              className="h-12 text-base"
            >
              <CheckIcon className="size-5" />
              {t('invitation.accept')}
            </Button>
            <Button
              variant="outline"
              data-testid="invitation-decline"
              onClick={() => void answer('no')}
              disabled={busy}
              className="h-12 text-base"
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

/** One labelled row of S6's details. */
function Detail({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-3.5 p-4 sm:px-5">
      <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary [&>svg]:size-[18px]">
        {icon}
      </span>
      <div className="min-w-0">
        <h2 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
          {label}
        </h2>
        <div className="mt-0.5">{children}</div>
      </div>
    </div>
  );
}
