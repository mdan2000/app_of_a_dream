/**
 * My-meetings plan step 3: S5 "My meetings" — one card per meeting with the place link, a
 * Details link to S6 and, by state, "I'll be there" / "Can't go" or "Cancel my place".
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import type { MyMeeting } from '@/modules/meetings/types';
import { MyMeetings } from '@/slots/me/my-meetings';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const PLACE = 'https://maps.app.goo.gl/abc123';
const base: MyMeeting = {
  invitationId: 'i1',
  slotDateTime: '2026-12-15T18:30:00.000Z',
  venueName: 'Biblioteca Café',
  address: 'Calle de Atocha 10',
  city: 'Madrid',
  mapUrl: PLACE,
  pricePerPerson: 8,
  reason: 'You share evenings.',
  response: null,
  state: 'invited',
  started: false,
};
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

function mount(meetings: MyMeeting[] | null, lang: 'en' | 'es' = 'en') {
  render(
    <I18nProvider initialLang={lang}>
      <MyMeetings initialMeetings={meetings} />
    </I18nProvider>,
  );
}
const card = (id = 'i1') =>
  within(
    screen.getAllByTestId('my-meeting').find((c) => c.dataset.invitationId === id) ??
      (() => {
        throw new Error(`no card ${id}`);
      })(),
  );

describe('My meetings', () => {
  it('shows the empty message when there are no meetings', () => {
    mount([]);
    expect(screen.getByRole('heading', { name: 'My meetings' })).toBeTruthy();
    expect(screen.getByTestId('my-meetings-empty').textContent).toBe(
      "No meetings yet. We'll show them here as soon as a group is approved.",
    );
  });

  it('says so when the list could not be loaded', () => {
    mount(null);
    expect(screen.getByRole('alert').textContent).toContain("Couldn't load your meetings");
  });

  it('shows time, place, price, reason, the place link and a Details link per card, in order', () => {
    mount([{ ...base, invitationId: 'i2', venueName: 'Later', pricePerPerson: 0 }, base]);
    const cards = screen.getAllByTestId('my-meeting');
    expect(cards.map((c) => c.dataset.invitationId)).toEqual(['i2', 'i1']);
    const first = card('i1');
    expect(first.getByTestId('my-meeting-where').textContent).toContain(
      'Biblioteca Café, Calle de Atocha 10',
    );
    expect(first.getByTestId('my-meeting-when').textContent).toMatch(/15/);
    expect(first.getByTestId('my-meeting-price').textContent).toBe('8 EUR per person');
    expect(card('i2').getByTestId('my-meeting-price').textContent).toBe('Free');
    expect(first.getByTestId('my-meeting-reason').textContent).toBe('You share evenings.');
    const map = first.getByTestId('my-meeting-map') as HTMLAnchorElement;
    expect(map.href).toBe(PLACE);
    expect(map.target).toBe('_blank');
    expect(map.rel).toContain('noopener');
    expect(first.getByTestId('my-meeting-details').getAttribute('href')).toBe('/invitation/i1');
    expect(first.getByTestId('my-meeting-state').textContent).toBe('Invited');
  });

  it('"I\'ll be there" answers yes and the card shows going in place', async () => {
    const send = vi
      .fn()
      .mockResolvedValue(ok({ outcome: 'recorded', response: 'yes', meetingCancelled: false }));
    vi.stubGlobal('fetch', send);
    mount([base]);
    fireEvent.click(card().getByTestId('my-meeting-accept'));
    expect(
      await card().findByText("You're going", { selector: '[data-testid="my-meeting-state"]' }),
    ).toBeTruthy();
    expect(send).toHaveBeenCalledWith(
      '/api/invitations/i1/respond',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ response: 'yes' }) }),
    );
    expect(card().queryByTestId('my-meeting-accept')).toBeNull();
    expect(card().getByTestId('my-meeting-cancel-place')).toBeTruthy();
  });

  it('"Can\'t go" answers no and the card says thanks, with no more buttons', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(ok({ outcome: 'left', response: 'no', meetingCancelled: false })),
    );
    mount([base]);
    fireEvent.click(card().getByTestId('my-meeting-decline'));
    expect(
      await card().findByText("Thanks for telling us. We'll find you another group."),
    ).toBeTruthy();
    expect(card().queryByRole('button')).toBeNull();
  });

  it('"Cancel my place" asks first; keeping it sends nothing, confirming answers no', async () => {
    const send = vi
      .fn()
      .mockResolvedValue(ok({ outcome: 'left', response: 'no', meetingCancelled: true }));
    vi.stubGlobal('fetch', send);
    mount([{ ...base, response: 'yes', state: 'going' }]);
    expect(card().getByTestId('my-meeting-state').textContent).toBe("You're going");
    expect(card().queryByTestId('my-meeting-accept')).toBeNull();
    fireEvent.click(card().getByTestId('my-meeting-cancel-place'));
    expect(card().getByRole('alertdialog').textContent).toContain('Cancel your place?');
    fireEvent.click(card().getByTestId('confirm-dialog-cancel'));
    expect(card().queryByRole('alertdialog')).toBeNull();
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(card().getByTestId('my-meeting-cancel-place'));
    fireEvent.click(card().getByTestId('confirm-dialog-confirm'));
    expect(
      await card().findByText("Thanks for telling us. We'll find you another group."),
    ).toBeTruthy();
    expect(send).toHaveBeenCalledWith(
      '/api/invitations/i1/respond',
      expect.objectContaining({ body: JSON.stringify({ response: 'no' }) }),
    );
  });

  it('an updated meeting offers to confirm the new details, then shows going', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(ok({ outcome: 'recorded', response: 'yes', meetingCancelled: false })),
    );
    mount([{ ...base, response: 'yes', state: 'updated' }]);
    expect(card().getByTestId('my-meeting-state').textContent).toBe('Updated');
    expect(card().getByTestId('my-meeting-cancel-place')).toBeTruthy();
    fireEvent.click(card().getByTestId('my-meeting-accept'));
    expect(await card().findByText("You're going")).toBeTruthy();
    expect(card().queryByTestId('my-meeting-accept')).toBeNull();
  });

  it('a cancelled meeting has no answer buttons but keeps the links', () => {
    mount([{ ...base, state: 'cancelled' }]);
    expect(card().getByTestId('my-meeting-state').textContent).toBe('Cancelled');
    expect(card().queryByRole('button')).toBeNull();
    expect(card().getByTestId('my-meeting-details')).toBeTruthy();
    expect(card().getByTestId('my-meeting-map')).toBeTruthy();
  });

  it('a meeting that started has no answer buttons', () => {
    mount([{ ...base, response: 'yes', state: 'going', started: true }]);
    expect(card().queryByRole('button')).toBeNull();
    expect(card().getByText('This meeting has already started')).toBeTruthy();
  });

  it('a refused answer and a failed request are said, and the buttons stay', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce(
        ok({ outcome: 'refused', response: null, meetingCancelled: false, reason: 'limit' }),
      )
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
    vi.stubGlobal('fetch', send);
    mount([base]);
    fireEvent.click(card().getByTestId('my-meeting-accept'));
    expect((await card().findByRole('alert')).textContent).toContain(
      'You already have 3 upcoming meetings.',
    );
    fireEvent.click(card().getByTestId('my-meeting-accept'));
    expect(await card().findByText("Couldn't save. Try again.")).toBeTruthy();
    expect(card().getByTestId('my-meeting-decline')).toBeTruthy();
  });

  it('a meeting cancelled meanwhile shows cancelled after answering', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(ok({ outcome: 'cancelled', response: null, meetingCancelled: true })),
    );
    mount([base]);
    fireEvent.click(card().getByTestId('my-meeting-accept'));
    expect(await card().findByText('Cancelled')).toBeTruthy();
    expect(card().queryByRole('button')).toBeNull();
  });

  it('is in Spanish too', () => {
    mount([{ ...base, pricePerPerson: 0 }], 'es');
    expect(screen.getByRole('heading', { name: 'Mis encuentros' })).toBeTruthy();
    expect(card().getByTestId('my-meeting-accept').textContent).toBe('Allí estaré');
    expect(card().getByTestId('my-meeting-details').textContent).toBe('Detalles');
    expect(card().getByTestId('my-meeting-state').textContent).toBe('Invitado/a');
    cleanup();
    mount([], 'es');
    expect(screen.getByTestId('my-meetings-empty').textContent).toBe(
      'Aún no tienes encuentros. Los verás aquí en cuanto se apruebe un grupo.',
    );
  });
});
