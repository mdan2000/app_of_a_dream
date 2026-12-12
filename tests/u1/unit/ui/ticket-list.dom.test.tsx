import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import { TicketList } from '@/slots/approver/ticket-list';
import type { TicketView } from '@/modules/meetings/types';

const ticket: TicketView = {
  ticketId: 't1',
  groupId: 'g1',
  status: 'pending',
  city: 'Madrid',
  memberCount: 4,
  slotDateTime: '2026-12-15T18:30:00.000Z',
  budgetCap: 10,
  reason: 'Skeleton match',
  venues: [
    {
      venueId: 'v1',
      city: 'Madrid',
      name: 'Café Uno',
      address: 'Calle 1',
      hostName: 'Lola',
      pricePerPerson: 0,
    },
  ],
};

const approveButton = () => screen.getByTestId('ticket-approve-t1') as HTMLButtonElement;

function renderList(tickets: TicketView[]) {
  render(
    <I18nProvider initialLang="en">
      <TicketList initialTickets={tickets} />
    </I18nProvider>,
  );
}

describe('S7 ticket list', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ status: 'approved' })));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the empty state', () => {
    renderList([]);
    expect(screen.getByText('No meetings waiting. Matching runs automatically.')).toBeTruthy();
  });

  it('lists a ticket, enables Approve after a venue is chosen, and calls approve', async () => {
    renderList([ticket]);
    const row = screen.getByTestId('ticket-row-t1').textContent;
    expect(row).toContain('Madrid');
    expect(row).toContain('4 people');
    expect(row).toContain('cap 10 EUR');
    expect(approveButton().disabled).toBe(true);
    fireEvent.change(screen.getByTestId('ticket-venue-t1'), { target: { value: 'v1' } });
    expect(approveButton().disabled).toBe(false);
    fireEvent.click(approveButton());
    expect(await screen.findByText('Approved. Invitations sent.')).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith(
      '/api/meetings/tickets/t1/approve',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ venueId: 'v1' }) }),
    );
  });

  it('shows an inline error when approve fails', async () => {
    vi.mocked(fetch).mockResolvedValue(Response.json({ error: 'internal' }, { status: 500 }));
    renderList([ticket]);
    fireEvent.change(screen.getByTestId('ticket-venue-t1'), { target: { value: 'v1' } });
    fireEvent.click(approveButton());
    expect(await screen.findByText("Couldn't approve. Try again.")).toBeTruthy();
  });
});
