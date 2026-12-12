import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import { InvitationCard } from '@/components/invitation-card';
import type { InvitationView, TicketView } from '@/modules/meetings/types';
import { STATUS_POLL_MS, StatusCard } from '@/slots/me/status-card';
import { TicketList } from '@/slots/approver/ticket-list';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const invitation: InvitationView = {
  invitationId: 'i1',
  ticketId: 't1',
  participantId: 'p1',
  slotDateTime: '2026-12-15T18:30:00.000Z',
  venueName: 'Biblioteca Café',
  address: 'Calle de Atocha 10',
  city: 'Madrid',
  hostName: 'Lucía',
  pricePerPerson: 0,
  reason: 'You share evenings.',
  response: null,
  cancelled: false,
  respondedAt: null,
  updatedAt: null,
  removed: false,
  started: false,
  updated: false,
  durationMin: 120,
  mapUrl: 'https://www.google.com/maps/search/?api=1&query=Biblioteca',
  venueMapUrl: null,
};
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
function mount(view: Partial<InvitationView> = {}, lang: 'en' | 'es' = 'en') {
  render(
    <I18nProvider initialLang={lang}>
      <InvitationCard invitation={{ ...invitation, ...view }} />
    </I18nProvider>,
  );
}

it('shows time, place and host with both answers available', () => {
  mount();
  expect(screen.getByTestId('invitation-where').textContent).toContain('Biblioteca Café');
  expect(screen.getByTestId('invitation-host').textContent).toBe('Lucía');
  expect(screen.getByRole('button', { name: "I'll be there" })).toBeTruthy();
  expect(screen.getByRole('button', { name: "Can't go" })).toBeTruthy();
});

it('sends yes for "I\'ll be there" and confirms; double click sends once', async () => {
  const send = vi
    .fn()
    .mockResolvedValue(ok({ outcome: 'recorded', response: 'yes', meetingCancelled: false }));
  vi.stubGlobal('fetch', send);
  mount();
  const button = screen.getByRole('button', { name: "I'll be there" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(await screen.findByText('See you there!')).toBeTruthy();
  expect(screen.queryByRole('button', { name: "Can't go" })).toBeNull();
  expect(send).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledWith(
    '/api/invitations/i1/respond',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ response: 'yes' }) }),
  );
});

it('"Can\'t go" shows the thank-you message and only offers to rejoin (meetings plan step 2)', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(ok({ outcome: 'left', response: 'no', meetingCancelled: false })),
  );
  mount();
  fireEvent.click(screen.getByRole('button', { name: "Can't go" }));
  expect(
    await screen.findByText("Thanks for telling us. We'll find you another group."),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: "Can't go" })).toBeNull();
  expect(screen.getByRole('button', { name: "I'll be there" })).toBeTruthy();
});

it('keeps the buttons and shows an alert when saving fails, then retries', async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
    .mockResolvedValueOnce(ok({ outcome: 'recorded', response: 'yes', meetingCancelled: false }));
  vi.stubGlobal('fetch', send);
  mount();
  fireEvent.click(screen.getByRole('button', { name: "I'll be there" }));
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't save");
  fireEvent.click(screen.getByRole('button', { name: "I'll be there" }));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(send).toHaveBeenCalledTimes(2);
});

it('says the meeting was cancelled, including when the answer arrives too late', async () => {
  mount({ cancelled: true });
  expect(screen.getByText(/was cancelled/i)).toBeTruthy();
  expect(screen.queryByRole('button', { name: "I'll be there" })).toBeNull();
  cleanup();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(ok({ outcome: 'cancelled', response: null, meetingCancelled: true })),
  );
  mount();
  fireEvent.click(screen.getByRole('button', { name: "I'll be there" }));
  expect(await screen.findByText(/was cancelled/i)).toBeTruthy();
});

it('shows cancellation even when a prior yes was recorded in another tab', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(ok({ outcome: 'cancelled', response: 'yes', meetingCancelled: true })),
  );
  mount();
  fireEvent.click(screen.getByRole('button', { name: "I'll be there" }));
  expect(await screen.findByText(/cancelled/i)).toBeTruthy();
  expect(screen.queryByText('Great, see you there!')).toBeNull();
  expect(screen.queryByText('See you there!')).toBeNull();
});

it('a cancelled meeting with an earlier yes opens as cancelled', () => {
  mount({ response: 'yes', cancelled: true });
  expect(screen.getByText(/was cancelled/i)).toBeTruthy();
  expect(screen.queryByText('See you there!')).toBeNull();
});

it('keeps the thank-you for the person whose "no" cancelled the meeting', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(ok({ outcome: 'left', response: 'no', meetingCancelled: true })),
  );
  mount();
  fireEvent.click(screen.getByRole('button', { name: "Can't go" }));
  expect(
    await screen.findByText("Thanks for telling us. We'll find you another group."),
  ).toBeTruthy();
  expect(screen.queryByText(/was cancelled/i)).toBeNull();
});

it('shows the city of the booked venue, not the participant profile', () => {
  mount({ city: 'Madrid' });
  expect(screen.getByTestId('invitation-where').textContent).toContain('(Madrid)');
});

it('resumes the earlier answer and speaks Spanish', () => {
  mount({ response: 'yes' }, 'es');
  expect(screen.getByText('¡Nos vemos allí!')).toBeTruthy();
  // After a yes only "Cancel my place" is offered (meetings plan step 2).
  expect(screen.queryByRole('button', { name: 'No puedo ir' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Allí estaré' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Cancelar mi plaza' })).toBeTruthy();
});

it('S7 lists approved meetings with attendance counts', () => {
  const approved: TicketView = {
    ticketId: 't9',
    groupId: 'g9',
    status: 'approved',
    city: 'Madrid',
    memberCount: 5,
    slotDateTime: '2026-12-15T18:30:00.000Z',
    budgetCap: 5,
    reason: 'r',
    venues: [],
    venueName: 'Biblioteca Café',
    attendance: { accepted: 2, declined: 1, noAnswer: 2 },
  };
  render(
    <I18nProvider initialLang="en">
      <TicketList initialTickets={[approved]} />
    </I18nProvider>,
  );
  // Nothing is pending, so S7 says so; approved meetings are under the Upcoming tab (plan step 3).
  expect(screen.getByText('No meetings waiting. Matching runs automatically.')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'Upcoming (1)' }));
  const row = screen.getByTestId('ticket-row-t9');
  expect(row.textContent).toContain('Biblioteca Café');
  expect(row.textContent).toContain('2 going');
  expect(row.textContent).toContain("1 can't go");
  expect(row.textContent).toContain('2 no answer');
});

it('shows the S5 cancelled wording on a cancelled meeting', () => {
  mount({ cancelled: true });
  expect(
    screen.getByText("Your meeting was cancelled. We'll find you another group."),
  ).toBeTruthy();
  cleanup();
  mount({ cancelled: true }, 'es');
  expect(screen.getByText('Tu encuentro se canceló. Te buscaremos otro grupo.')).toBeTruthy();
});

it('shows the answer that stands when the server kept an earlier one', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(ok({ outcome: 'recorded', response: 'yes', meetingCancelled: false })),
  );
  mount();
  fireEvent.click(screen.getByRole('button', { name: "Can't go" }));
  expect(await screen.findByText('See you there!')).toBeTruthy();
});

it('announces the confirmation politely and disables both buttons while sending', async () => {
  let release: (value: unknown) => void = () => undefined;
  vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise((resolve) => (release = resolve))));
  mount();
  fireEvent.click(screen.getByRole('button', { name: "I'll be there" }));
  expect(
    (screen.getByRole('button', { name: "I'll be there" }) as HTMLButtonElement).disabled,
  ).toBe(true);
  expect((screen.getByRole('button', { name: "Can't go" }) as HTMLButtonElement).disabled).toBe(
    true,
  );
  release(ok({ outcome: 'recorded', response: 'yes', meetingCancelled: false }));
  const confirmation = await screen.findByText('See you there!');
  expect(confirmation.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
});

it('never shows other members on the invitation', () => {
  mount();
  expect(document.body.textContent).not.toMatch(/members|people|miembros|personas/i);
});

describe('S7 approve feedback', () => {
  const pending: TicketView = {
    ticketId: 't1',
    groupId: 'g1',
    status: 'pending',
    city: 'Madrid',
    memberCount: 4,
    slotDateTime: '2026-12-15T18:30:00.000Z',
    budgetCap: 10,
    reason: 'r',
    venues: [
      {
        venueId: 'v1',
        city: 'Madrid',
        name: 'Café',
        address: 'c',
        hostName: 'h',
        pricePerPerson: 0,
      },
    ],
  };
  const list = (lang: 'en' | 'es' = 'en') =>
    render(
      <I18nProvider initialLang={lang}>
        <TicketList initialTickets={[pending]} />
      </I18nProvider>,
    );

  it('explains the disabled Approve button with "Choose a venue" until one is picked', () => {
    list();
    const button = screen.getByTestId('ticket-approve-t1') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    const hint = document.getElementById(button.getAttribute('aria-describedby')!);
    expect(hint?.textContent).toBe('Choose a venue');
    fireEvent.change(screen.getByTestId('ticket-venue-t1'), { target: { value: 'v1' } });
    expect(button.getAttribute('aria-describedby')).toBeNull();
  });

  it('reloads the venues when the group changed before approval (a +1 joined)', async () => {
    const changed: TicketView = { ...pending, memberCount: 5, budgetCap: 5 };
    const send = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ field: 'venueId' }) })
      .mockResolvedValueOnce(ok([changed]));
    vi.stubGlobal('fetch', send);
    list();
    fireEvent.change(screen.getByTestId('ticket-venue-t1'), { target: { value: 'v1' } });
    fireEvent.click(screen.getByTestId('ticket-approve-t1'));
    expect(
      await screen.findByText('This group changed (someone joined). Choose a venue again.'),
    ).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId('ticket-row-t1').textContent).toContain('5 people'),
    );
    expect(send).toHaveBeenLastCalledWith('/api/meetings/tickets', { cache: 'no-store' });
    expect((screen.getByTestId('ticket-venue-t1') as HTMLSelectElement).value).toBe('');
  });

  it('says "Already approved" when the meeting was approved by someone else first', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok({ status: 'already_approved' })));
    list();
    fireEvent.change(screen.getByTestId('ticket-venue-t1'), { target: { value: 'v1' } });
    fireEvent.click(screen.getByTestId('ticket-approve-t1'));
    expect(await screen.findByText('Already approved.')).toBeTruthy();
  });

  it('says the meeting can no longer be approved when it was cancelled or its time came', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok({ status: 'closed' })));
    list();
    fireEvent.change(screen.getByTestId('ticket-venue-t1'), { target: { value: 'v1' } });
    fireEvent.click(screen.getByTestId('ticket-approve-t1'));
    expect(
      await screen.findByText(
        'This meeting can no longer be approved: it was cancelled or its time has passed.',
      ),
    ).toBeTruthy();
  });

  it('speaks Spanish and sends once on a double click', async () => {
    const send = vi.fn().mockResolvedValue(ok({ status: 'approved' }));
    vi.stubGlobal('fetch', send);
    list('es');
    fireEvent.change(screen.getByTestId('ticket-venue-t1'), { target: { value: 'v1' } });
    const button = screen.getByTestId('ticket-approve-t1');
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await screen.findByText('Aprobado. Invitaciones enviadas.')).toBeTruthy();
    expect(send).toHaveBeenCalledOnce();
  });

  it('refreshes the list on its own so attendance counts stay current', async () => {
    vi.useFakeTimers();
    try {
      const approved: TicketView = {
        ...pending,
        status: 'approved',
        venues: [],
        venueName: 'Café',
        attendance: { accepted: 0, declined: 0, noAnswer: 4 },
      };
      const updated = { ...approved, attendance: { accepted: 3, declined: 0, noAnswer: 1 } };
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(ok([updated])));
      render(
        <I18nProvider initialLang="en">
          <TicketList initialTickets={[approved]} />
        </I18nProvider>,
      );
      fireEvent.click(screen.getByRole('tab', { name: 'Upcoming (1)' }));
      expect(screen.getByTestId('ticket-row-t1').textContent).toContain('4 no answer');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_100);
      });
      expect(screen.getByTestId('ticket-row-t1').textContent).toContain('3 going');
      expect(fetch).toHaveBeenCalledWith('/api/meetings/tickets', expect.anything());
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('S5 status card follows the meeting (polling)', () => {
  it('moves waiting -> invited -> cancelled, in Spanish too', async () => {
    vi.useFakeTimers();
    try {
      const answers = [
        { state: 'invited', invitationId: 'i1' },
        { state: 'cancelled' },
        { state: 'waiting' },
      ];
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(async () => ok(answers.shift())),
      );
      render(
        <I18nProvider initialLang="es">
          <StatusCard initialStatus={{ state: 'waiting' }} />
        </I18nProvider>,
      );
      const card = () => screen.getByTestId('status-card');
      expect(card().textContent).toBe('Estamos buscando tu grupo.');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(STATUS_POLL_MS + 100);
      });
      expect(card().textContent).toBe('¡Estás invitado/a! Ver tu encuentro ->');
      expect(screen.getByTestId('status-invitation-link').getAttribute('href')).toBe(
        '/invitation/i1',
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(STATUS_POLL_MS);
      });
      expect(card().textContent).toBe('Tu encuentro se canceló. Te buscaremos otro grupo.');
      expect(card().getAttribute('aria-live')).toBe('polite');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(STATUS_POLL_MS);
      });
      expect(card().textContent).toBe('Estamos buscando tu grupo.');
    } finally {
      vi.useRealTimers();
    }
  });
});
