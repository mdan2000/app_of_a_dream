/** Meetings plan steps 3-5 on S7: tabs, attendance with names, cancel and change meetings. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import type { TicketView } from '@/modules/meetings/types';
import { TicketList } from '@/slots/approver/ticket-list';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

const pending: TicketView = {
  ticketId: 'tp',
  groupId: 'gp',
  status: 'pending',
  city: 'Sevilla',
  memberCount: 3,
  slotDateTime: '2026-12-15T18:30:00.000Z',
  budgetCap: 10,
  reason: 'Pending reason',
  venues: [],
};
const upcoming: TicketView = {
  ticketId: 'tu',
  groupId: 'gu',
  status: 'approved',
  phase: 'upcoming',
  city: 'Madrid',
  memberCount: 4,
  slotDateTime: '2026-12-15T18:30:00.000Z',
  budgetCap: 10,
  reason: 'You all like design',
  venueId: 'v1',
  venueName: 'Biblioteca Café',
  venues: [
    {
      venueId: 'v1',
      city: 'Madrid',
      name: 'Biblioteca Café',
      address: 'a',
      hostName: 'h',
      pricePerPerson: 0,
    },
    {
      venueId: 'v2',
      city: 'Madrid',
      name: 'Café Dos',
      address: 'b',
      hostName: 'h',
      pricePerPerson: 5,
    },
  ],
  slots: ['weekday-evening', 'weekend-morning'],
  attendance: { accepted: 1, declined: 1, noAnswer: 2 },
  attendees: [
    { participantId: 'p1', name: 'Ana', response: 'yes', removed: false },
    { participantId: 'p2', name: 'Bea', response: 'no', removed: false },
    { participantId: 'p3', name: 'Carla', response: null, removed: false },
    { participantId: 'p4', name: 'Dani', response: null, removed: false },
  ],
};
const current: TicketView = {
  ...upcoming,
  ticketId: 'tc',
  groupId: 'gc',
  phase: 'current',
  city: 'Valencia',
  venues: [],
  slots: undefined,
};
const cancelledPast: TicketView = {
  ...upcoming,
  ticketId: 'tx',
  groupId: 'gx',
  status: 'cancelled',
  phase: 'upcoming',
  venues: [],
  slots: undefined,
};

function list(tickets: TicketView[], lang: 'en' | 'es' = 'en') {
  render(
    <I18nProvider initialLang={lang}>
      <TicketList initialTickets={tickets} poll={false} />
    </I18nProvider>,
  );
}

describe('S7 tabs (step 3)', () => {
  it('shows Pending first, with a count on every tab', () => {
    list([pending, upcoming, current]);
    expect(screen.getByRole('tab', { name: 'Pending (1)' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('tab', { name: 'Upcoming (1)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Now (1)' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Past' })).toBeTruthy();
    expect(screen.getByTestId('ticket-row-tp')).toBeTruthy();
    expect(screen.queryByTestId('ticket-row-tu')).toBeNull();
  });

  it('Upcoming shows city, time, venue, size, reason and attendance with names', () => {
    list([pending, upcoming, current]);
    fireEvent.click(screen.getByTestId('meetings-tab-upcoming'));
    expect(screen.getByRole('tab', { name: 'Upcoming (1)' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    const row = screen.getByTestId('ticket-row-tu');
    expect(row.textContent).toContain('Madrid');
    expect(row.textContent).toContain('4 people');
    expect(row.textContent).toContain('Biblioteca Café');
    expect(row.textContent).toContain('You all like design');
    expect(row.textContent).toContain("1 going | 1 can't go | 2 no answer");
    const people = within(screen.getByTestId('attendees-tu'));
    expect(people.getByText('Ana').parentElement!.textContent).toContain('Going');
    expect(people.getByText('Bea').parentElement!.textContent).toContain("Can't go");
    expect(people.getByText('Carla').parentElement!.textContent).toContain('No answer');
    expect(screen.queryByTestId('ticket-row-tc')).toBeNull();
  });

  it('Now shows meetings that started less than 2 hours ago', () => {
    list([upcoming, current]);
    fireEvent.click(screen.getByTestId('meetings-tab-current'));
    expect(screen.getByTestId('ticket-row-tc').textContent).toContain('Valencia');
    // Venue, time and members no longer change once a meeting has started.
    expect(screen.queryByTestId('meeting-venue-tc')).toBeNull();
    expect(screen.queryByTestId('meeting-time-tc')).toBeNull();
    expect(screen.queryByTestId('member-remove-tc-p3')).toBeNull();
  });

  it('Past loads only when opened, and marks cancelled meetings', async () => {
    const send = vi.fn().mockResolvedValue(ok([cancelledPast]));
    vi.stubGlobal('fetch', send);
    list([pending]);
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('meetings-tab-past'));
    expect(await screen.findByTestId('ticket-row-tx')).toBeTruthy();
    expect(send).toHaveBeenCalledWith('/api/meetings?scope=past', { cache: 'no-store' });
    expect(screen.getByTestId('ticket-row-tx').textContent).toContain('Cancelled');
  });

  it('says when a tab is empty, and speaks Spanish', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok([])));
    list([], 'es');
    expect(screen.getByRole('tab', { name: 'Pendientes (0)' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('meetings-tab-upcoming'));
    expect(screen.getByText('No hay encuentros aquí.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('meetings-tab-past'));
    await waitFor(() => expect(screen.getByText('No hay encuentros aquí.')).toBeTruthy());
  });

  it('shows an error when Past cannot load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }),
    );
    list([]);
    fireEvent.click(screen.getByTestId('meetings-tab-past'));
    expect((await screen.findByRole('alert')).textContent).toContain(
      "Couldn't load past meetings.",
    );
  });
});

describe('S7 cancel a meeting (step 4)', () => {
  it('asks first, then cancels and refreshes the list', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(ok({ status: 'cancelled' }))
      .mockResolvedValueOnce(ok([pending]));
    vi.stubGlobal('fetch', send);
    list([pending, upcoming]);
    fireEvent.click(screen.getByTestId('meetings-tab-upcoming'));
    fireEvent.click(screen.getByTestId('meeting-cancel-tu'));
    expect(screen.getByRole('alertdialog').textContent).toContain('Cancel this meeting?');
    fireEvent.click(screen.getByTestId('confirm-dialog-cancel'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('meeting-cancel-tu'));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    expect(await screen.findByText('Meeting cancelled. Members were told.')).toBeTruthy();
    expect(send).toHaveBeenCalledWith(
      '/api/meetings/tu/cancel',
      expect.objectContaining({ method: 'POST' }),
    );
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Upcoming (0)' })).toBeTruthy());
  });

  it('shows an alert when cancelling fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }),
    );
    list([upcoming], 'es');
    fireEvent.click(screen.getByTestId('meetings-tab-upcoming'));
    fireEvent.click(screen.getByTestId('meeting-cancel-tu'));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'No se pudo guardar el cambio. Inténtalo de nuevo.',
    );
  });

  it('a meeting happening now can be cancelled too, past ones cannot', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok([cancelledPast])));
    list([current]);
    fireEvent.click(screen.getByTestId('meetings-tab-current'));
    expect(screen.getByTestId('meeting-cancel-tc')).toBeTruthy();
    fireEvent.click(screen.getByTestId('meetings-tab-past'));
    await screen.findByTestId('ticket-row-tx');
    expect(screen.queryByTestId('meeting-cancel-tx')).toBeNull();
  });
});

describe('S7 change venue or time, remove a member (step 5)', () => {
  const open = () => {
    list([upcoming]);
    fireEvent.click(screen.getByTestId('meetings-tab-upcoming'));
  };

  it('changes the venue to another usable one', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(ok({ status: 'changed' }))
      .mockResolvedValueOnce(ok([{ ...upcoming, venueId: 'v2', venueName: 'Café Dos' }]));
    vi.stubGlobal('fetch', send);
    open();
    const select = screen.getByTestId('meeting-venue-tu') as HTMLSelectElement;
    expect(select.value).toBe('v1');
    const save = screen.getByTestId('meeting-venue-save-tu') as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(select, { target: { value: 'v2' } });
    fireEvent.click(save);
    expect(await screen.findByText('Meeting updated. Members were told.')).toBeTruthy();
    expect(send).toHaveBeenCalledWith(
      '/api/meetings/tu/venue',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ venueId: 'v2' }) }),
    );
  });

  it('changes the time to a slot the whole group shares', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(ok({ status: 'changed' }))
      .mockResolvedValue(ok([upcoming]));
    vi.stubGlobal('fetch', send);
    open();
    const select = screen.getByTestId('meeting-time-tu') as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'Choose a time',
      'Weekday evening',
      'Weekend morning',
    ]);
    fireEvent.change(select, { target: { value: 'weekend-morning' } });
    fireEvent.click(screen.getByTestId('meeting-time-save-tu'));
    expect(await screen.findByText('Meeting updated. Members were told.')).toBeTruthy();
    expect(send).toHaveBeenCalledWith(
      '/api/meetings/tu/time',
      expect.objectContaining({ body: JSON.stringify({ slot: 'weekend-morning' }) }),
    );
  });

  it('shows the server reason when a time clashes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ field: 'slot', message: 'clash' }),
      }),
    );
    open();
    fireEvent.change(screen.getByTestId('meeting-time-tu'), {
      target: { value: 'weekend-morning' },
    });
    fireEvent.click(screen.getByTestId('meeting-time-save-tu'));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'That change breaks a rule (time, venue or meeting limits). Choose another.',
    );
  });

  it('removes a member after asking', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(ok({ status: 'removed', meetingCancelled: false }))
      .mockResolvedValue(ok([upcoming]));
    vi.stubGlobal('fetch', send);
    open();
    // Someone who already left or was removed has no Remove button.
    expect(screen.queryByTestId('member-remove-tu-p2')).toBeNull();
    fireEvent.click(screen.getByTestId('member-remove-tu-p3'));
    expect(screen.getByRole('alertdialog').textContent).toContain(
      'Remove Carla from this meeting?',
    );
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    expect(await screen.findByText('Member removed. They go back to matching.')).toBeTruthy();
    expect(send).toHaveBeenCalledWith(
      '/api/meetings/tu/members/p3/remove',
      expect.objectContaining({ method: 'POST' }),
    );
  });
});

describe('S7 approval that left members out (step 6)', () => {
  const withVenue: TicketView = {
    ...pending,
    venues: [
      {
        venueId: 'v1',
        city: 'Sevilla',
        name: 'Café',
        address: 'c',
        hostName: 'h',
        pricePerPerson: 0,
      },
    ],
  };

  it('names the members left out because of their other meetings', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          ok({ status: 'approved', removed: [{ participantId: 'p1', name: 'Ana' }] }),
        ),
    );
    list([withVenue]);
    fireEvent.change(screen.getByTestId('ticket-venue-tp'), { target: { value: 'v1' } });
    fireEvent.click(screen.getByTestId('ticket-approve-tp'));
    expect(await screen.findByText('Approved. Invitations sent.')).toBeTruthy();
    expect(
      screen.getByText(
        'Some members already had 3 meetings or another meeting at this time, so they were left out: Ana.',
      ),
    ).toBeTruthy();
  });

  it('says so when too few were left and the meeting was cancelled', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          ok({ status: 'cancelled', removed: [{ participantId: 'p1', name: 'Ana' }] }),
        ),
    );
    list([withVenue]);
    fireEvent.change(screen.getByTestId('ticket-venue-tp'), { target: { value: 'v1' } });
    fireEvent.click(screen.getByTestId('ticket-approve-tp'));
    expect(
      await screen.findByText('Too few members were left, so the meeting was cancelled.'),
    ).toBeTruthy();
  });
});
