'use client';

/**
 * C10 S7 `ticketList` slot (U4, meetings plan steps 3-5): tabs for Pending (venue pick and
 * Approve), Upcoming, Now and Past meetings, with attendance by name and the approver's changes.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';
import type { MessageKey } from '@/lib/i18n';
import type { Attendee, TicketView } from '@/modules/meetings/types';

/** How often S7 reloads the list so attendance counts and new tickets show up on their own. */
export const TICKETS_POLL_MS = 5_000;

function PendingRow({ ticket, onStale }: { ticket: TicketView; onStale?: () => void }) {
  const { lang, t } = useI18n();
  const [venueId, setVenueId] = useState('');
  const [state, setState] = useState<
    'ready' | 'loading' | 'approved' | 'already' | 'cancelled' | 'closed' | 'stale' | 'error'
  >('ready');
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const sending = useRef(false);

  const approve = async () => {
    if (sending.current) return;
    sending.current = true;
    setState('loading');
    try {
      const response = await fetch(
        `/api/meetings/tickets/${encodeURIComponent(ticket.ticketId)}/approve`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ venueId }),
        },
      );
      if (response.status === 400) {
        // The group changed under us (a +1 joined and lowered the cap): reload its venues.
        setVenueId('');
        setState('stale');
        onStale?.();
        return;
      }
      if (!response.ok) {
        setState('error');
        return;
      }
      const body = (await response.json().catch(() => null)) as {
        status?: string;
        removed?: Array<{ name: string }>;
      } | null;
      setLeftOut((body?.removed ?? []).map((r) => r.name));
      setState(
        body?.status === 'already_approved'
          ? 'already'
          : body?.status === 'cancelled'
            ? 'cancelled'
            : body?.status === 'closed'
              ? 'closed'
              : 'approved',
      );
    } catch {
      setState('error');
    } finally {
      sending.current = false;
    }
  };

  const when = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  }).format(new Date(ticket.slotDateTime));
  const selectId = `venue-${ticket.ticketId}`;
  const hintId = `venue-hint-${ticket.ticketId}`;

  if (state === 'cancelled' || state === 'closed') {
    return (
      <Card data-testid={`ticket-row-${ticket.ticketId}`}>
        <p role="status" aria-live="polite">
          {t(state === 'cancelled' ? 'approver.cancelledTooFew' : 'approver.closed')}
        </p>
      </Card>
    );
  }

  if (state === 'approved' || state === 'already') {
    return (
      <Card data-testid={`ticket-row-${ticket.ticketId}`}>
        <div role="status" aria-live="polite">
          <p>
            <span aria-hidden="true">✓ </span>
            <span>
              {t(state === 'approved' ? 'approver.approved' : 'approver.alreadyApproved')}
            </span>
          </p>
          {leftOut.length > 0 && (
            <p className="mt-1 text-sm">
              {t('approver.removedForLimits', { names: leftOut.join(', ') })}
            </p>
          )}
        </div>
      </Card>
    );
  }

  return (
    <Card data-testid={`ticket-row-${ticket.ticketId}`}>
      <h2 className="text-lg font-semibold">
        {ticket.city} | {t('approver.people', { count: ticket.memberCount })} | {when} |{' '}
        {t('approver.cap', { cap: ticket.budgetCap })}
      </h2>
      <p className="text-sm text-muted-foreground">
        {t('approver.why', { reason: ticket.reason })}
      </p>
      {ticket.newFaces && (
        <p className="text-sm" data-testid={`ticket-new-faces-${ticket.ticketId}`}>
          {ticket.newFaces.newPairs === ticket.newFaces.pairs
            ? t('approver.allNew')
            : t('approver.newFaces', ticket.newFaces)}
        </p>
      )}
      <div className="mt-3 flex flex-col gap-2 md:flex-row md:items-end">
        <div className="flex-1">
          <label htmlFor={selectId} className="block text-sm font-medium">
            {t('approver.venue')}
          </label>
          <select
            id={selectId}
            data-testid={`ticket-venue-${ticket.ticketId}`}
            className="h-11 w-full rounded-md border border-border bg-background px-2"
            value={venueId}
            onChange={(e) => setVenueId(e.target.value)}
          >
            <option value="">{t('approver.chooseVenue')}</option>
            {ticket.venues.map((v) => (
              <option key={v.venueId} value={v.venueId}>
                {v.name} ({v.pricePerPerson} EUR)
              </option>
            ))}
          </select>
        </div>
        <Button
          data-testid={`ticket-approve-${ticket.ticketId}`}
          disabled={venueId === '' || state === 'loading'}
          aria-busy={state === 'loading'}
          aria-describedby={venueId === '' ? hintId : undefined}
          onClick={approve}
        >
          {t('approver.approve')}
        </Button>
        {venueId === '' && (
          <p id={hintId} className="text-sm text-muted-foreground">
            {t('approver.chooseVenue')}
          </p>
        )}
      </div>
      {(state === 'error' || state === 'stale') && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          <span>
            {t((state === 'stale' ? 'approver.stale' : 'approver.error') satisfies MessageKey)}
          </span>
        </p>
      )}
    </Card>
  );
}

function whenOf(slotDateTime: string, lang: string) {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  }).format(new Date(slotDateTime));
}

function answerKey(a: Attendee): MessageKey {
  if (a.removed) return 'approver.answer.removed';
  if (a.response === 'yes') return 'approver.answer.yes';
  return a.response === 'no' ? 'approver.answer.no' : 'approver.answer.none';
}

/** POSTs one approver change; true when the server accepted it. */
async function post(path: string, body?: unknown): Promise<Response | null> {
  try {
    return await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    return null;
  }
}

/**
 * An approved (or cancelled) meeting: details and attendance with names (step 3); the approver
 * can cancel it until it is over (step 4).
 */
function MeetingRow({
  ticket,
  onChanged,
}: {
  ticket: TicketView;
  /** Called with what to announce after a change the server accepted. */
  onChanged?: (notice: MessageKey) => void;
}) {
  const { lang, t } = useI18n();
  const a = ticket.attendance ?? { accepted: 0, declined: 0, noAnswer: 0 };
  const id = encodeURIComponent(ticket.ticketId);
  const live = ticket.status === 'approved' && ticket.phase !== 'past';
  const changeable = live && ticket.phase !== 'current';
  const [confirm, setConfirm] = useState<null | 'cancel' | Attendee>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<null | 'error' | 'refused'>(null);
  const [venueId, setVenueId] = useState(ticket.venueId ?? '');
  const [slot, setSlot] = useState('');

  async function change(path: string, body: unknown, done: MessageKey) {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    const response = await post(path, body);
    setBusy(false);
    setConfirm(null);
    if (!response?.ok) {
      // 400: the server refused the change (another city, a clash, a slot not shared).
      setFailed(response?.status === 400 ? 'refused' : 'error');
      return;
    }
    onChanged?.(done);
  }

  return (
    <Card data-testid={`ticket-row-${ticket.ticketId}`}>
      <h3 className="text-lg font-semibold">
        {ticket.city} | {t('approver.people', { count: ticket.memberCount })} |{' '}
        {whenOf(ticket.slotDateTime, lang)}
        {ticket.status === 'cancelled' && (
          <span className="ml-2 rounded bg-muted px-2 text-sm font-normal">
            {t('approver.cancelledLabel')}
          </span>
        )}
      </h3>
      <p className="text-sm">{ticket.venueName}</p>
      <p className="text-sm text-muted-foreground">
        {t('approver.why', { reason: ticket.reason })}
      </p>
      <p className="text-sm text-muted-foreground">{t('approver.attendance', { ...a })}</p>
      {ticket.attendees && ticket.attendees.length > 0 && (
        <details className="mt-2 text-sm" open>
          <summary>{t('approver.attendees')}</summary>
          <ul data-testid={`attendees-${ticket.ticketId}`} className="mt-1 space-y-1">
            {ticket.attendees.map((person) => (
              <li key={person.participantId} className="flex flex-wrap items-center gap-2">
                <span>{person.name}</span>
                <span className="text-muted-foreground">{t(answerKey(person))}</span>
                {changeable && person.response !== 'no' && !person.removed && (
                  <Button
                    variant="ghost"
                    className="min-h-9 px-2"
                    data-testid={`member-remove-${ticket.ticketId}-${person.participantId}`}
                    aria-label={t('approver.removeLabel', { name: person.name })}
                    onClick={() => setConfirm(person)}
                  >
                    {t('approver.remove')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {changeable && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div>
            <label
              htmlFor={`meeting-venue-${ticket.ticketId}`}
              className="block text-sm font-medium"
            >
              {t('approver.changeVenue')}
            </label>
            <div className="flex gap-2">
              <select
                id={`meeting-venue-${ticket.ticketId}`}
                data-testid={`meeting-venue-${ticket.ticketId}`}
                className="h-11 w-full rounded-md border border-border bg-background px-2"
                value={venueId}
                onChange={(e) => setVenueId(e.target.value)}
              >
                {ticket.venues.map((v) => (
                  <option key={v.venueId} value={v.venueId}>
                    {v.name} ({v.pricePerPerson} EUR)
                  </option>
                ))}
              </select>
              <Button
                data-testid={`meeting-venue-save-${ticket.ticketId}`}
                disabled={busy || venueId === '' || venueId === ticket.venueId}
                onClick={() =>
                  void change(`/api/meetings/${id}/venue`, { venueId }, 'approver.updatedDone')
                }
              >
                {t('approver.save')}
              </Button>
            </div>
          </div>
          <div>
            <label
              htmlFor={`meeting-time-${ticket.ticketId}`}
              className="block text-sm font-medium"
            >
              {t('approver.changeTime')}
            </label>
            <div className="flex gap-2">
              <select
                id={`meeting-time-${ticket.ticketId}`}
                data-testid={`meeting-time-${ticket.ticketId}`}
                className="h-11 w-full rounded-md border border-border bg-background px-2"
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
              >
                <option value="">{t('approver.chooseTime')}</option>
                {(ticket.slots ?? []).map((s) => (
                  <option key={s} value={s}>
                    {t(`slot.${s}`)}
                  </option>
                ))}
              </select>
              <Button
                data-testid={`meeting-time-save-${ticket.ticketId}`}
                disabled={busy || slot === ''}
                onClick={() =>
                  void change(`/api/meetings/${id}/time`, { slot }, 'approver.updatedDone')
                }
              >
                {t('approver.save')}
              </Button>
            </div>
          </div>
        </div>
      )}
      {live && (
        <div className="mt-3 flex flex-wrap gap-2">
          {confirm === null && (
            <Button
              variant="outline"
              data-testid={`meeting-cancel-${ticket.ticketId}`}
              onClick={() => setConfirm('cancel')}
            >
              {t('approver.cancelMeeting')}
            </Button>
          )}
        </div>
      )}
      {confirm === 'cancel' && (
        <ConfirmDialog
          title={t('approver.cancelTitle')}
          body={t('approver.cancelBody')}
          confirmLabel={t('approver.cancelConfirm')}
          cancelLabel={t('approver.keep')}
          busy={busy}
          onConfirm={() =>
            void change(`/api/meetings/${id}/cancel`, undefined, 'approver.cancelDone')
          }
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm !== null && confirm !== 'cancel' && (
        <ConfirmDialog
          title={t('approver.removeTitle', { name: confirm.name })}
          body={t('approver.removeBody')}
          confirmLabel={t('approver.removeConfirm')}
          cancelLabel={t('approver.keep')}
          busy={busy}
          onConfirm={() =>
            void change(
              `/api/meetings/${id}/members/${encodeURIComponent(confirm.participantId)}/remove`,
              undefined,
              'approver.removedDone',
            )
          }
          onCancel={() => setConfirm(null)}
        />
      )}
      {failed && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          {t(failed === 'refused' ? 'approver.changeRefused' : 'approver.changeError')}
        </p>
      )}
    </Card>
  );
}

type Tab = 'pending' | 'upcoming' | 'current' | 'past';
const TABS: Tab[] = ['pending', 'upcoming', 'current', 'past'];

type PastState =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'ready'; tickets: TicketView[] }
  | { state: 'error' };

export function TicketList({
  initialTickets,
  poll = true,
}: {
  initialTickets: TicketView[];
  poll?: boolean;
}) {
  const { t } = useI18n();
  const [tickets, setTickets] = useState(initialTickets);
  const [tab, setTab] = useState<Tab>('pending');
  const [past, setPast] = useState<PastState>({ state: 'idle' });
  const [notice, setNotice] = useState<MessageKey | null>(null);
  // The server page re-renders (a round finished, router.refresh) with fresh tickets.
  const [served, setServed] = useState(initialTickets);
  if (served !== initialTickets) {
    setServed(initialTickets);
    setTickets(initialTickets);
  }
  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/meetings/tickets', { cache: 'no-store' });
      if (response.ok) setTickets((await response.json()) as TicketView[]);
    } catch {
      // Keep what is on screen; the next poll retries.
    }
  }, []);
  const loadPast = useCallback(async () => {
    setPast({ state: 'loading' });
    try {
      const response = await fetch('/api/meetings?scope=past', { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setPast({ state: 'ready', tickets: (await response.json()) as TicketView[] });
    } catch {
      setPast({ state: 'error' });
    }
  }, []);
  useEffect(() => {
    if (!poll) return;
    const timer = setInterval(() => void refresh(), TICKETS_POLL_MS);
    return () => clearInterval(timer);
  }, [poll, refresh]);

  const byTab: Record<Exclude<Tab, 'past'>, TicketView[]> = {
    pending: tickets.filter((ticket) => ticket.status === 'pending'),
    // A view without a phase (older server) counts as upcoming.
    upcoming: tickets.filter(
      (ticket) => ticket.status === 'approved' && (ticket.phase ?? 'upcoming') === 'upcoming',
    ),
    current: tickets.filter((ticket) => ticket.status === 'approved' && ticket.phase === 'current'),
  };
  const choose = (next: Tab) => {
    setTab(next);
    setNotice(null);
    if (next === 'past') void loadPast();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]!;
    choose(next);
    document.getElementById(`meetings-tab-${next}`)?.focus();
  };
  const label = (name: Tab) =>
    name === 'past'
      ? t('approver.tab.past')
      : t(`approver.tab.${name}`, { count: byTab[name].length });
  const empty = <p>{t('approver.tabEmpty')}</p>;

  let panel: React.ReactNode;
  if (tab === 'pending') {
    panel =
      byTab.pending.length === 0 ? (
        <p>{t('approver.empty')}</p>
      ) : (
        byTab.pending.map((ticket) => (
          <PendingRow key={ticket.ticketId} ticket={ticket} onStale={() => void refresh()} />
        ))
      );
  } else if (tab === 'past') {
    panel =
      past.state === 'error' ? (
        <p role="alert" className="text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          {t('approver.pastError')}
        </p>
      ) : past.state === 'ready' ? (
        past.tickets.length === 0 ? (
          empty
        ) : (
          past.tickets.map((ticket) => <MeetingRow key={ticket.ticketId} ticket={ticket} />)
        )
      ) : (
        <p aria-busy="true">{t('approver.pastLoading')}</p>
      );
  } else {
    panel =
      byTab[tab].length === 0
        ? empty
        : byTab[tab].map((ticket) => (
            <MeetingRow
              key={ticket.ticketId}
              ticket={ticket}
              onChanged={(done) => {
                setNotice(done);
                void refresh();
              }}
            />
          ));
  }

  return (
    <section aria-label={t('approver.tabs')} className="mt-6">
      <div
        role="tablist"
        className="inline-flex flex-wrap gap-1 rounded-2xl border border-border bg-card p-1"
        onKeyDown={onKeyDown}
      >
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`meetings-tab-${name}`}
            data-testid={`meetings-tab-${name}`}
            aria-selected={tab === name}
            aria-controls="meetings-panel"
            tabIndex={tab === name ? 0 : -1}
            onClick={() => choose(name)}
            className={
              'min-h-10 rounded-xl px-4 text-sm font-semibold transition-colors ' +
              (tab === name
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground')
            }
          >
            {label(name)}
          </button>
        ))}
      </div>
      {notice && (
        <p role="status" aria-live="polite" className="mt-3 text-sm">
          <span aria-hidden="true">✓ </span>
          {t(notice)}
        </p>
      )}
      <div
        role="tabpanel"
        id="meetings-panel"
        aria-labelledby={`meetings-tab-${tab}`}
        className="mt-4 space-y-3"
      >
        {panel}
      </div>
    </section>
  );
}
