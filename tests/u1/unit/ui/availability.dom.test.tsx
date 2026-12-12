/** Fairness plan step 8: the S5 "Looking for meetings / Taking a break" switch. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import type { Lang } from '@/lib/i18n';
import { AvailabilitySwitch } from '@/slots/me/availability';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const LOOKING = 'Looking for new meetings';
const BREAK = "Taking a break — don't invite me to new meetings";

function mount(initialPaused = false, lang: Lang = 'en') {
  render(
    <I18nProvider initialLang={lang}>
      <AvailabilitySwitch initialPaused={initialPaused} />
    </I18nProvider>,
  );
  return screen.getByTestId('availability-switch');
}

it('starts as looking and saves a break for the signed-in person', async () => {
  const send = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ paused: true }) });
  vi.stubGlobal('fetch', send);
  const toggle = mount();
  expect(toggle.getAttribute('role')).toBe('switch');
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  expect(screen.getByTestId('availability-label').textContent).toBe(LOOKING);
  fireEvent.click(toggle);
  expect(await screen.findByText(BREAK)).toBeTruthy();
  expect(toggle.getAttribute('aria-checked')).toBe('false');
  expect(send).toHaveBeenCalledWith(
    '/api/me/availability',
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ paused: true }) }),
  );
});

it('switches back to looking from a break', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, json: async () => ({ paused: false }) }),
  );
  const toggle = mount(true);
  expect(screen.getByTestId('availability-label').textContent).toBe(BREAK);
  fireEvent.click(toggle);
  expect(await screen.findByText(LOOKING)).toBeTruthy();
});

it('keeps the old state and says so when saving fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
  const toggle = mount();
  fireEvent.click(toggle);
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't save");
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  expect(screen.getByTestId('availability-label').textContent).toBe(LOOKING);
});

it('speaks Spanish', () => {
  mount(true, 'es');
  expect(screen.getByTestId('availability-label').textContent).toBe(
    'Me tomo un descanso: sin invitaciones a nuevos encuentros',
  );
  cleanup();
  mount(false, 'es');
  expect(screen.getByTestId('availability-label').textContent).toBe('Busco nuevos encuentros');
});
