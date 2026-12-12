/** Fairness plan step 6: S7's pending ticket shows how many pairs in the group are new. */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import type { TicketView } from '@/modules/meetings/types';
import { TicketList } from '@/slots/approver/ticket-list';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const pending: TicketView = {
  ticketId: 't1',
  groupId: 'g1',
  status: 'pending',
  city: 'Madrid',
  memberCount: 4,
  slotDateTime: '2026-12-15T18:30:00.000Z',
  budgetCap: 10,
  reason: 'You share evenings.',
  venues: [],
};

function list(ticket: TicketView, lang: 'en' | 'es' = 'en') {
  render(
    <I18nProvider initialLang={lang}>
      <TicketList initialTickets={[ticket]} poll={false} />
    </I18nProvider>,
  );
}

it('shows "New faces: N of M pairs never met" when some pairs met before', () => {
  list({ ...pending, newFaces: { newPairs: 5, pairs: 6 } });
  expect(screen.getByTestId('ticket-new-faces-t1').textContent).toBe(
    'New faces: 5 of 6 pairs never met',
  );
});

it('says everyone is new when no pair met before, in English and Spanish', () => {
  list({ ...pending, newFaces: { newPairs: 6, pairs: 6 } });
  expect(screen.getByTestId('ticket-new-faces-t1').textContent).toBe(
    'Everyone is new to each other',
  );
  cleanup();
  list({ ...pending, newFaces: { newPairs: 6, pairs: 6 } }, 'es');
  expect(screen.getByTestId('ticket-new-faces-t1').textContent).toBe('Nadie se conoce todavía');
  cleanup();
  list({ ...pending, newFaces: { newPairs: 1, pairs: 3 } }, 'es');
  expect(screen.getByTestId('ticket-new-faces-t1').textContent).toBe(
    'Caras nuevas: 1 de 3 parejas no se conocían',
  );
});

it('shows nothing without the history', () => {
  list(pending);
  expect(screen.queryByTestId('ticket-new-faces-t1')).toBeNull();
});
