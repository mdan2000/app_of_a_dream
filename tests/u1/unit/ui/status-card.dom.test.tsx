import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Status } from '@/contracts/status';
import { I18nProvider } from '@/components/i18n-provider';
import { StatusCard } from '@/slots/me/status-card';

const cases: Array<[Status, string]> = [
  [{ state: 'waiting' }, "We're finding your group."],
  [{ state: 'not_this_round' }, "Not this round. We'll try again in the next one."],
  [{ state: 'out_of_area' }, 'The demo runs in Madrid, Barcelona, Valencia and Sevilla for now.'],
  [{ state: 'invited', invitationId: 'inv-1' }, "You're invited! See your meeting ->"],
  [{ state: 'cancelled' }, "Your meeting was cancelled. We'll find you another group."],
];

describe('S5 status card', () => {
  afterEach(cleanup);

  it.each(cases)('renders %j as its text', (status, text) => {
    render(
      <I18nProvider initialLang="en">
        <StatusCard initialStatus={status} poll={false} />
      </I18nProvider>,
    );
    expect(screen.getByTestId('status-card').textContent).toContain(text);
  });

  it('links the invited status to S6 and announces politely', () => {
    render(
      <I18nProvider initialLang="es">
        <StatusCard initialStatus={{ state: 'invited', invitationId: 'inv-1' }} poll={false} />
      </I18nProvider>,
    );
    expect(screen.getByTestId('status-invitation-link').getAttribute('href')).toBe(
      '/invitation/inv-1',
    );
    expect(screen.getByTestId('status-card').textContent).toContain('¡Estás invitado/a!');
    expect(screen.getByTestId('status-card').getAttribute('aria-live')).toBe('polite');
  });
});
