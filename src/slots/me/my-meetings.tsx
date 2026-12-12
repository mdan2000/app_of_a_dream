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

const REFUSED: Record<Exclude<RefusedReason, 'started'>, MessageKey> = {
  removed: 'invitation.refused.removed',
  limit: 'invitation.refused.limit',
  overlap: 'invitation.refused.overlap',
};

export function MyMeetings({ initialMeetings }: { initialMeetings: MyMeeting[] | null }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby="my-meetings-title" data-testid="my-meetings" className="space-y-3">
      <h2 id="my-meetings-title" className="text-lg font-semibold">
        {t('meetings.title')}
      </h2>
      {initialMeetings === null ? (
        <p role="alert" className="text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          {t('meetings.loadError')}
        </p>
      ) : initialMeetings.length === 0 ? (
        <p data-testid="my-meetings-empty" className="text-muted-foreground">
          {t('meetings.empty')}
        </p>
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

  return (
    <Card
      data-testid="my-meeting"
      data-invitation-id={meeting.invitationId}
      className="space-y-2"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <CardTitle className="text-base" data-testid="my-meeting-when">
          {when}
        </CardTitle>
        {!left && (
          <span data-testid="my-meeting-state" className="text-sm font-medium">
            {t(STATE_LABEL[state])}
          </span>
        )}
      </div>
      <p data-testid="my-meeting-where">
        {meeting.venueName}, {meeting.address} ({meeting.city})
      </p>
      <p data-testid="my-meeting-price" className="text-sm">
        {meeting.pricePerPerson === 0
          ? t('invitation.free')
          : t('invitation.pricePerPerson', { price: meeting.pricePerPerson })}
      </p>
      <p data-testid="my-meeting-reason" className="text-sm text-muted-foreground">
        {meeting.reason}
      </p>
      <div className="flex flex-wrap gap-4 text-sm">
        <a
          href={meeting.mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="my-meeting-map"
          className="underline"
        >
          {t('invitation.map')}
        </a>
        <a
          href={`/invitation/${encodeURIComponent(meeting.invitationId)}`}
          data-testid="my-meeting-details"
          className="underline"
        >
          {t('meetings.details')}
        </a>
      </div>

      {left && (
        <p role="status">
          {refusal === 'removed' ? t('invitation.removed') : t('invitation.declined')}
        </p>
      )}
      {!left && !cancelled && started && <p role="status">{t('invitation.started')}</p>}
      {open && (
        <div className="flex flex-wrap gap-2">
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
