'use client';

/**
 * S5 "My meetings" (my-meetings plan step 3): one card per upcoming or current meeting, newest
 * first, with the place link and a Details link to S6. "I'll be there" / "Can't go" while
 * invited, "Cancel my place" (confirmed first) while going; answers go to the same
 * POST /api/invitations/{id}/respond as S6 and the card updates in place.
 */
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { CalendarIcon, ChevronRightIcon, EuroIcon, PinIcon } from '@/components/ui/icons';
import type { MessageKey } from '@/lib/i18n';
import type {
  InvitationAnswer,
  MyMeeting,
  MyMeetingState,
  RefusedReason,
  RespondResult,
} from '@/modules/meetings/types';

const STATE_LABEL: Record<MyMeetingState, MessageKey> = {
  invited: 'meetings.state.invited',
  going: 'meetings.state.going',
  updated: 'meetings.state.updated',
  cancelled: 'meetings.state.cancelled',
};

const STATE_PILL: Record<MyMeetingState, string> = {
  invited: 'bg-accent-soft text-accent-foreground',
  going: 'bg-success-soft text-success',
  updated: 'bg-warning-soft text-warning',
  cancelled: 'bg-muted text-muted-foreground',
};

export const PILL_LINK =
  'inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 font-semibold transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring';

/** Decorative calendar tile; the full date is the card title. */
export function DateTile({
  weekday,
  day,
  month,
  muted = false,
}: {
  weekday: string;
  day: string;
  month: string;
  muted?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={`flex w-16 shrink-0 flex-col items-center self-start overflow-hidden rounded-2xl border text-center ${
        muted
          ? 'border-border bg-muted text-muted-foreground'
          : 'border-primary/15 bg-primary-soft text-primary'
      }`}
    >
      <span
        className={`w-full py-0.5 text-[11px] font-bold tracking-wider uppercase ${
          muted ? 'bg-border text-muted-foreground' : 'bg-primary text-primary-foreground'
        }`}
      >
        {weekday}
      </span>
      <span className="pt-1 text-2xl leading-none font-extrabold">{day}</span>
      <span className="pb-1.5 text-xs font-semibold uppercase">{month}</span>
    </div>
  );
}

const REFUSED: Record<Exclude<RefusedReason, 'started'>, MessageKey> = {
  removed: 'invitation.refused.removed',
  limit: 'invitation.refused.limit',
  overlap: 'invitation.refused.overlap',
};

export function MyMeetings({ initialMeetings }: { initialMeetings: MyMeeting[] | null }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="my-meetings-title" data-testid="my-meetings" className="space-y-3">
      <div className="pt-4">
        <h2 id="my-meetings-title" className="text-xl font-extrabold tracking-tight">
          {t('meetings.title')}
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{t('meetings.subtitle')}</p>
      </div>
      {initialMeetings === null ? (
        <p role="alert" className="rounded-xl bg-destructive-soft p-3 text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          {t('meetings.loadError')}
        </p>
      ) : initialMeetings.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-border px-6 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
            <CalendarIcon />
          </span>
          <p data-testid="my-meetings-empty" className="max-w-xs text-sm text-muted-foreground">
            {t('meetings.empty')}
          </p>
        </div>
      ) : (
        initialMeetings.map((meeting) => (
          <MyMeetingCard key={meeting.invitationId} meeting={meeting} />
        ))
      )}
    </section>
  );
}

function MyMeetingCard({ meeting }: { meeting: MyMeeting }) {
  const { lang, t } = useI18n();
  const [response, setResponse] = useState<InvitationAnswer | null>(meeting.response);
  const [cancelled, setCancelled] = useState(meeting.state === 'cancelled');
  const [updated, setUpdated] = useState(meeting.state === 'updated');
  const [refusal, setRefusal] = useState<RefusedReason | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const started = meeting.started || refusal === 'started';
  const left = response === 'no' || refusal === 'removed';
  const state: MyMeetingState = cancelled
    ? 'cancelled'
    : updated
      ? 'updated'
      : response === 'yes'
        ? 'going'
        : 'invited';

  async function answer(next: InvitationAnswer) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    setRefusal(null);
    try {
      const res = await fetch(
        `/api/invitations/${encodeURIComponent(meeting.invitationId)}/respond`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ response: next }),
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const result = (await res.json()) as RespondResult;
      // The answer the server says stands (another tab or S6 may have changed it).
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

  const when = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
  }).format(new Date(meeting.slotDateTime));
  const open = !left && !cancelled && !started;

  const date = new Date(meeting.slotDateTime);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
      ...options,
      timeZone: 'Europe/Madrid',
    }).format(date);

  return (
    <Card
      data-testid="my-meeting"
      data-invitation-id={meeting.invitationId}
      className={`space-y-4 ${cancelled || left ? 'opacity-75' : ''}`}
      aria-live="polite"
    >
      <div className="flex gap-4">
        <DateTile
          weekday={part({ weekday: 'short' })}
          day={part({ day: 'numeric' })}
          month={part({ month: 'short' })}
          muted={cancelled || left}
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <CardTitle className="text-base leading-snug" data-testid="my-meeting-when">
              {when}
            </CardTitle>
            {!left && (
              <span
                data-testid="my-meeting-state"
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATE_PILL[state]}`}
              >
                {t(STATE_LABEL[state])}
              </span>
            )}
          </div>
          <p data-testid="my-meeting-where" className="flex items-start gap-1.5 text-sm">
            <PinIcon className="mt-0.5 size-4 shrink-0 text-accent" />
            <span>
              <span className="font-semibold">{meeting.venueName}</span>, {meeting.address} (
              {meeting.city})
            </span>
          </p>
          <p
            data-testid="my-meeting-price"
            className="flex items-center gap-1.5 text-sm text-muted-foreground"
          >
            <EuroIcon className="size-4 shrink-0" />
            {meeting.pricePerPerson === 0
              ? t('invitation.free')
              : t('invitation.pricePerPerson', { price: meeting.pricePerPerson })}
          </p>
        </div>
      </div>
      <p
        data-testid="my-meeting-reason"
        className="rounded-xl bg-muted px-4 py-3 text-sm leading-relaxed text-muted-foreground"
      >
        {meeting.reason}
      </p>
      <div className="flex flex-wrap gap-2 text-sm">
        <a
          href={meeting.mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="my-meeting-map"
          className={PILL_LINK}
        >
          <PinIcon className="size-4" />
          {t('invitation.map')}
        </a>
        <a
          href={`/invitation/${encodeURIComponent(meeting.invitationId)}`}
          data-testid="my-meeting-details"
          className={PILL_LINK}
        >
          {t('meetings.details')}
          <ChevronRightIcon className="size-4" />
        </a>
      </div>

      {left && (
        <p role="status" className="text-sm font-medium">
          {refusal === 'removed' ? t('invitation.removed') : t('invitation.declined')}
        </p>
      )}
      {!left && !cancelled && started && (
        <p role="status" className="text-sm font-medium">
          {t('invitation.started')}
        </p>
      )}
      {open && (
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          {(response === null || (response === 'yes' && updated)) && (
            <Button
              data-testid="my-meeting-accept"
              onClick={() => void answer('yes')}
              disabled={busy}
              aria-busy={busy}
            >
              {t('invitation.accept')}
            </Button>
          )}
          {response === null && (
            <Button
              variant="outline"
              data-testid="my-meeting-decline"
              onClick={() => void answer('no')}
              disabled={busy}
            >
              {t('invitation.decline')}
            </Button>
          )}
          {response === 'yes' && !confirming && (
            <Button
              variant="outline"
              data-testid="my-meeting-cancel-place"
              onClick={() => setConfirming(true)}
              disabled={busy}
            >
              {t('invitation.cancelPlace')}
            </Button>
          )}
        </div>
      )}
      {open && confirming && (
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
      {refusal && refusal !== 'started' && refusal !== 'removed' && (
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
    </Card>
  );
}
