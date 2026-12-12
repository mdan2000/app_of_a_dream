import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import { InvitationCard } from '@/components/invitation-card';
import type { InvitationView, TicketView } from '@/modules/meetings/types';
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
  hostName: 'Lucía',
  response: null,
  cancelled: false,
};
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
function mount(view: Partial<InvitationView> = {}, lang: 'en' | 'es' = 'en') {
  render(
    <I18nProvider initialLang={lang}>
      <InvitationCard invitation={{ ...invitation, ...view }} city="Madrid" />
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
  const send = vi.fn().mockResolvedValue(ok({ outcome: 'recorded', meetingCancelled: false }));
  vi.stubGlobal('fetch', send);
  mount();
  const button = screen.getByRole('button', { name: "I'll be there" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(await screen.findByText(/see you there/i)).toBeTruthy();
  expect(send).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledWith(
    '/api/invitations/i1/respond',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ response: 'yes' }) }),
  );
});

it('"Can\'t go" shows the thank-you message and hides the answers', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(ok({ outcome: 'left', meetingCancelled: false })),
  );
  mount();
  fireEvent.click(screen.getByRole('button', { name: "Can't go" }));
  expect(
    await screen.findByText("Thanks for telling us. We'll find you another group."),
  ).toBeTruthy();
  expect(screen.queryByRole('button', { name: "I'll be there" })).toBeNull();
});

it('keeps the buttons and shows an alert when saving fails, then retries', async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
    .mockResolvedValueOnce(ok({ outcome: 'recorded', meetingCancelled: false }));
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
    vi.fn().mockResolvedValue(ok({ outcome: 'cancelled', meetingCancelled: true })),
  );
  mount();
  fireEvent.click(screen.getByRole('button', { name: "I'll be there" }));
  expect(await screen.findByText(/was cancelled/i)).toBeTruthy();
});

it('resumes the earlier answer and speaks Spanish', () => {
  mount({ response: 'yes' }, 'es');
  expect(screen.getByText(/Nos vemos/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'No puedo ir' })).toBeTruthy();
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
  const row = screen.getByTestId('ticket-row-t9');
  expect(row.textContent).toContain('Biblioteca Café');
  expect(row.textContent).toContain('2 going');
  expect(row.textContent).toContain("1 can't go");
  expect(row.textContent).toContain('2 no answer');
  expect(screen.queryByText('No meetings waiting. Matching runs automatically.')).toBeNull();
});
