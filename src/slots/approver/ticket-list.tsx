'use client';

/** C10 S7 `ticketList` slot — SKELETON STUB, U4 replaces it: bare ticket list + Approve. */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useI18n } from '@/components/i18n-provider';
import type { MessageKey } from '@/lib/i18n';
import type { TicketView } from '@/modules/meetings/types';

function TicketRow({ ticket }: { ticket: TicketView }) {
  const { lang, t } = useI18n();
  const [venueId, setVenueId] = useState('');
  const [state, setState] = useState<'ready' | 'loading' | 'approved' | 'error'>('ready');

  const approve = async () => {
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
      setState(response.ok ? 'approved' : 'error');
    } catch {
      setState('error');
    }
  };

  const when = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  }).format(new Date(ticket.slotDateTime));
  const selectId = `venue-${ticket.ticketId}`;

  if (ticket.status === 'approved') {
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

  if (state === 'approved') {
    return (
      <Card data-testid={`ticket-row-${ticket.ticketId}`}>
        <p role="status">
          <span aria-hidden="true">✓ </span>
          <span>{t('approver.approved')}</span>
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
          onClick={approve}
        >
          {t('approver.approve')}
        </Button>
      </div>
      {state === 'error' && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          <span aria-hidden="true">⚠ </span>
          <span>{t('approver.error' satisfies MessageKey)}</span>
        </p>
      )}
    </Card>
  );
}

export function TicketList({ initialTickets }: { initialTickets: TicketView[] }) {
  const { t } = useI18n();
  const pending = initialTickets.filter((ticket) => ticket.status === 'pending');
  const approved = initialTickets.filter((ticket) => ticket.status === 'approved');
  return (
    <>
      <section aria-labelledby="pending-title" className="mt-6 space-y-3">
        <h2 id="pending-title" className="text-lg font-semibold">
          {t('approver.title')} ({pending.length})
        </h2>
        {pending.length === 0
          ? approved.length === 0 && <p>{t('approver.empty')}</p>
          : pending.map((ticket) => <TicketRow key={ticket.ticketId} ticket={ticket} />)}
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
