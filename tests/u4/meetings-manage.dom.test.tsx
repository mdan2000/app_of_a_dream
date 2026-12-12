/** Meetings plan steps 1-2 (S6) on the DOM: details, then confirming and changing your mind. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import { InvitationCard } from '@/components/invitation-card';
import type { InvitationView } from '@/modules/meetings/types';
import { StatusCard } from '@/slots/me/status-card';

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
  pricePerPerson: 8,
  reason: 'You all want to talk about design.',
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

function mount(view: Partial<InvitationView> = {}, lang: 'en' | 'es' = 'en') {
  render(
    <I18nProvider initialLang={lang}>
      <InvitationCard invitation={{ ...invitation, ...view }} />
    </I18nProvider>,
  );
}

describe('S6 details (step 1)', () => {
  it('shows why we matched you, the price, 2 hours, a map link and Add to calendar', () => {
    mount();
    expect(screen.getByTestId('invitation-reason').textContent).toBe(
      'You all want to talk about design.',
    );
    expect(screen.getByTestId('invitation-price').textContent).toBe('8 EUR per person');
    expect(screen.getByTestId('invitation-duration').textContent).toBe('2 hours');
    const map = screen.getByTestId('invitation-map') as HTMLAnchorElement;
    expect(map.getAttribute('href')).toBe(invitation.mapUrl);
    expect(map.getAttribute('target')).toBe('_blank');
    expect(map.getAttribute('rel')).toBe('noopener noreferrer');
    expect(map.textContent).toBe('Open in Google Maps');
    const calendar = screen.getByTestId('invitation-calendar') as HTMLAnchorElement;
    expect(calendar.getAttribute('href')).toBe('/api/invitations/i1/calendar.ics');
    expect(calendar.textContent).toBe('Add to calendar');
  });

  it('says a free venue is free, in Spanish too', () => {
    mount({ pricePerPerson: 0 }, 'es');
    expect(screen.getByTestId('invitation-price').textContent).toBe('Gratis');
    expect(screen.getByTestId('invitation-duration').textContent).toBe('2 horas');
    expect(screen.getByTestId('invitation-calendar').textContent).toBe('Añadir al calendario');
    expect(screen.getByText('Por qué os emparejamos')).toBeTruthy();
  });
});

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const recorded = (response: 'yes' | 'no' | null, outcome = 'recorded', meetingCancelled = false) =>
  ok({ outcome, response, meetingCancelled });

describe('S6 confirm, then change your mind (step 2)', () => {
  it('after a yes shows "You\'re going" and a Cancel my place button behind a confirmation', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(recorded('yes'))
      .mockResolvedValueOnce(recorded('no', 'left'));
    vi.stubGlobal('fetch', send);
    mount();
    fireEvent.click(screen.getByRole('button', { name: "I'll be there" }));
    expect(await screen.findByTestId('invitation-going')).toBeTruthy();
    expect(screen.getByTestId('invitation-going').textContent).toBe("You're going");
    fireEvent.click(screen.getByTestId('invitation-cancel-place'));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toContain('Cancel your place?');
    // Keeping the place closes the dialog and sends nothing.
    fireEvent.click(screen.getByTestId('confirm-dialog-cancel'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(send).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByTestId('invitation-cancel-place'));
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    expect(
      await screen.findByText("Thanks for telling us. We'll find you another group."),
    ).toBeTruthy();
    expect(send).toHaveBeenLastCalledWith(
      '/api/invitations/i1/respond',
      expect.objectContaining({ body: JSON.stringify({ response: 'no' }) }),
    );
  });

  it('after a no offers "I\'ll be there" again to rejoin', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(recorded('yes')));
    mount({ response: 'no' });
    expect(screen.getByText("Thanks for telling us. We'll find you another group.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: "I'll be there" }));
    expect(await screen.findByText('See you there!')).toBeTruthy();
  });

  it('shows why a change was refused and keeps the answer that stands', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          ok({ outcome: 'refused', reason: 'limit', response: 'no', meetingCancelled: false }),
        ),
    );
    mount({ response: 'no' });
    fireEvent.click(screen.getByRole('button', { name: "I'll be there" }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'You already have 3 upcoming meetings.',
    );
    expect(screen.getByText("Thanks for telling us. We'll find you another group.")).toBeTruthy();
  });

  it.each([
    ['started', 'This meeting has already started'],
    ['overlap', 'You have another meeting at this time.'],
    ['removed', "You were removed from this meeting. We'll find you another group."],
  ])('explains a refusal: %s', async (reason, text) => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          ok({ outcome: 'refused', reason, response: null, meetingCancelled: false }),
        ),
    );
    mount();
    fireEvent.click(screen.getByRole('button', { name: "I'll be there" }));
    expect(await screen.findByText(text)).toBeTruthy();
    // Once started or removed, nothing can be answered any more.
    if (reason !== 'overlap') expect(screen.queryByRole('button')).toBeNull();
  });

  it('once started, offers no buttons and says so (Spanish too)', () => {
    mount({ response: 'yes', started: true });
    expect(screen.getByText('This meeting has already started')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    mount({ response: null, started: true }, 'es');
    expect(screen.getByText('Este encuentro ya ha empezado')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a removed member is told so and cannot answer', () => {
    mount({ response: 'no', removed: true });
    expect(
      screen.getByText("You were removed from this meeting. We'll find you another group."),
    ).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('S6 and S5 after the approver changed the meeting (step 5)', () => {
  it('S6 says the meeting changed; "I\'ll be there" confirms the new details', async () => {
    const send = vi.fn().mockResolvedValue(recorded('yes'));
    vi.stubGlobal('fetch', send);
    mount({ response: 'yes', updated: true });
    expect(screen.getByTestId('invitation-updated').textContent).toBe(
      'This meeting changed. Check the new time and place.',
    );
    fireEvent.click(screen.getByTestId('invitation-reconfirm'));
    await waitFor(() => expect(screen.queryByTestId('invitation-updated')).toBeNull());
    expect(screen.getByTestId('invitation-cancel-place')).toBeTruthy();
  });

  it('S5 shows "Meeting updated" with a link to the invitation, in Spanish too', () => {
    render(
      <I18nProvider initialLang="en">
        <StatusCard initialStatus={{ state: 'updated', invitationId: 'i7' }} poll={false} />
      </I18nProvider>,
    );
    const link = screen.getByTestId('status-invitation-link');
    expect(link.textContent).toBe('Your meeting was updated. See the new details ->');
    expect(link.getAttribute('href')).toBe('/invitation/i7');
    cleanup();
    render(
      <I18nProvider initialLang="es">
        <StatusCard initialStatus={{ state: 'updated', invitationId: 'i7' }} poll={false} />
      </I18nProvider>,
    );
    expect(screen.getByTestId('status-invitation-link').textContent).toBe(
      'Tu encuentro ha cambiado. Ver los nuevos detalles ->',
    );
  });
});
