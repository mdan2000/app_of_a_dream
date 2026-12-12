import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppHeader } from '@/components/app-header';
import { I18nProvider } from '@/components/i18n-provider';
import { SignInForm } from '@/components/sign-in-form';

function renderS1(navigate = vi.fn()) {
  render(
    <I18nProvider initialLang="en">
      <AppHeader />
      <SignInForm onNavigate={navigate} />
    </I18nProvider>,
  );
  return navigate;
}

const input = (testId: string) => screen.getByTestId(testId) as HTMLInputElement;
const button = (testId: string) => screen.getByTestId(testId) as HTMLButtonElement;
const type = (testId: string, value: string) =>
  fireEvent.change(input(testId), { target: { value } });

describe('S1 sign in', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('keeps Continue disabled until name and email are non-blank', () => {
    renderS1();
    expect(button('sign-in-continue').disabled).toBe(true);
    type('sign-in-name', 'Ana');
    expect(button('sign-in-continue').disabled).toBe(true);
    type('sign-in-email', '   ');
    expect(button('sign-in-continue').disabled).toBe(true);
    type('sign-in-email', 'ana@example.com');
    expect(button('sign-in-continue').disabled).toBe(false);
  });

  it('shows the field error and keeps the typed values', async () => {
    vi.mocked(fetch).mockResolvedValue(
      Response.json(
        { field: 'email', message: 'Enter a valid email, like ana@example.com' },
        { status: 400 },
      ),
    );
    renderS1();
    type('sign-in-name', 'Ana');
    type('sign-in-email', 'ana@nowhere');
    fireEvent.click(button('sign-in-continue'));
    expect(await screen.findByText('Enter a valid email, like ana@example.com')).toBeTruthy();
    expect(input('sign-in-name').value).toBe('Ana');
    expect(input('sign-in-email').value).toBe('ana@nowhere');
    expect(input('sign-in-email').getAttribute('aria-invalid')).toBe('true');
  });

  it('shows the generic error and keeps the values when the service is down', async () => {
    vi.mocked(fetch).mockResolvedValue(
      Response.json({ error: 'service_unavailable' }, { status: 503 }),
    );
    renderS1();
    type('sign-in-name', 'Ana');
    type('sign-in-email', 'ana@example.com');
    fireEvent.click(button('sign-in-continue'));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Something went wrong. Try again.',
    );
    expect(input('sign-in-email').value).toBe('ana@example.com');
  });

  it('navigates to the next route after a successful sign-in', async () => {
    vi.mocked(fetch).mockResolvedValue(Response.json({ participantId: 'p1', next: '/connect' }));
    const navigate = renderS1();
    type('sign-in-name', 'Ana');
    type('sign-in-email', 'ana@example.com');
    fireEvent.click(button('sign-in-continue'));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/connect'));
    expect(fetch).toHaveBeenCalledWith(
      '/api/auth/participant',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ name: 'Ana', email: 'ana@example.com' }),
      }),
    );
  });

  it('"I approve meetings" reveals Password and refuses a non-approver with an alert', async () => {
    vi.mocked(fetch).mockResolvedValue(
      Response.json({ message: 'Not an approver account' }, { status: 401 }),
    );
    renderS1();
    expect(screen.queryByTestId('sign-in-password')).toBeNull();
    fireEvent.click(button('sign-in-approver-toggle'));
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(button('sign-in-submit-approver').textContent).toBe('Sign in as approver');
    type('sign-in-email', 'ana@team.test');
    type('sign-in-password', 'wrong');
    fireEvent.click(button('sign-in-submit-approver'));
    expect((await screen.findByRole('alert')).textContent).toContain('Not an approver account');
  });

  it('switches every label and the lang attribute with the EN/ES toggle', () => {
    renderS1();
    expect(document.documentElement.lang).toBe('en');
    fireEvent.click(button('lang-es'));
    expect(document.documentElement.lang).toBe('es');
    expect(screen.getByLabelText('Nombre')).toBeTruthy();
    expect(button('sign-in-continue').textContent).toBe('Continuar');
    expect(screen.getByText('Conoce gente con la que conectarás.')).toBeTruthy();
    expect(document.cookie).toContain('lang=es');
    fireEvent.click(button('lang-en'));
    expect(screen.getByLabelText('Name')).toBeTruthy();
    expect(document.documentElement.lang).toBe('en');
  });
});
