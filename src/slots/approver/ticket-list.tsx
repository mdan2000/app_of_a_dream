'use client';

/** C10 S7 `ticketList` slot (U4): pending meetings with venue pick and Approve, then approved ones. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';
import type { MessageKey } from '@/lib/i18n';
import type { TicketView } from '@/modules/meetings/types';

/** How often S7 reloads the list so attendance counts and new tickets show up on their own. */
export const TICKETS_POLL_MS = 5_000;

function TicketRow({ ticket, onStale }: { ticket: TicketView; onStale?: () => void }) {
  const { lang, t } = useI18n();
  const [venueId, setVenueId] = useState('');
  const [state, setState] = useState<
    'ready' | 'loading' | 'approved' | 'already' | 'stale' | 'error'
  >('ready');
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
      const body = (await response.json().catch(() => null)) as { status?: string } | null;
      setState(body?.status === 'already_approved' ? 'already' : 'approved');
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

  if (ticket.status === 'approved' && state !== 'approved' && state !== 'already') {
    const a = ticket.attendance ?? { accepted: 0, declined: 0, noAnswer: 0 };
    return (
      <Card data-testid={`ticket-row-${ticket.ticketId}`}>
        <h2 className="text-lg font-semibold">
          {ticket.city} | {t('approver.people', { count: ticket.memberCount })} | {when}
        </h2>
        <p className="text-sm">{ticket.venueName}</p>
        <p className="text-sm text-muted-foreground">{t('approver.attendance', { ...a })}</p>
      </Card>
    );
  }

  if (state === 'approved' || state === 'already') {
    return (
      <Card data-testid={`ticket-row-${ticket.ticketId}`}>
        <p role="status" aria-live="polite">
          <span aria-hidden="true">✓ </span>
          <span>{t(state === 'approved' ? 'approver.approved' : 'approver.alreadyApproved')}</span>
        </p>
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

export function TicketList({
  initialTickets,
  poll = true,
}: {
  initialTickets: TicketView[];
  poll?: boolean;
}) {
  const { t } = useI18n();
  const [tickets, setTickets] = useState(initialTickets);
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
  useEffect(() => {
    if (!poll) return;
    const timer = setInterval(() => void refresh(), TICKETS_POLL_MS);
    return () => clearInterval(timer);
  }, [poll, refresh]);
  const pending = tickets.filter((ticket) => ticket.status === 'pending');
  const approved = tickets.filter((ticket) => ticket.status === 'approved');
  return (
    <>
      <section aria-labelledby="pending-title" className="mt-6 space-y-3">
        <h2 id="pending-title" className="text-lg font-semibold">
          {t('approver.title')} ({pending.length})
        </h2>
        {pending.length === 0 ? (
          <p>{t('approver.empty')}</p>
        ) : (
          pending.map((ticket) => (
            <TicketRow key={ticket.ticketId} ticket={ticket} onStale={() => void refresh()} />
          ))
        )}
      </section>
      {approved.length > 0 && (
        <section aria-labelledby="approved-title" className="mt-6 space-y-3">
          <h2 id="approved-title" className="text-lg font-semibold">
            {t('approver.meetings')} ({approved.length})
          </h2>
          {approved.map((ticket) => (
            <TicketRow key={ticket.ticketId} ticket={ticket} />
          ))}
        </section>
      )}
    </>
  );
}
