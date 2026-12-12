import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppHeader } from '@/components/app-header';
import { I18nProvider } from '@/components/i18n-provider';

const { pathname } = vi.hoisted(() => ({ pathname: { value: '/me' } }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));

function renderHeader(
  role: 'participant' | 'approver' | null,
  lang: 'en' | 'es' = 'en',
  path = '/me',
) {
  pathname.value = path;
  render(
    <I18nProvider initialLang={lang}>
      <AppHeader role={role} />
    </I18nProvider>,
  );
}

describe('App header navigation', () => {
  afterEach(cleanup);

  it('shows no navigation when signed out, and the name leads to sign-in', () => {
    renderHeader(null, 'en', '/');
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByTestId('sign-out')).toBeNull();
    expect(screen.getByTestId('app-home').getAttribute('href')).toBe('/');
  });

  it('gives a participant links to meetings, profile, their agent and the chat', () => {
    renderHeader('participant');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['My meetings', '/me'],
      ['My profile', '/me/profile'],
      ['Connect my agent', '/connect'],
      ['Chat', '/chat'],
    ]);
    expect(screen.getByTestId('app-home').getAttribute('href')).toBe('/me');
    expect(screen.getByTestId('sign-out')).toBeTruthy();
  });

  it('marks My meetings and My profile as separate pages', () => {
    renderHeader('participant', 'en', '/me/profile');
    expect(screen.getByTestId('nav-profile').getAttribute('aria-current')).toBe('page');
    expect(screen.getByTestId('nav-meetings').getAttribute('aria-current')).toBeNull();
    cleanup();
    renderHeader('participant', 'en', '/me');
    expect(screen.getByTestId('nav-meetings').getAttribute('aria-current')).toBe('page');
    expect(screen.getByTestId('nav-profile').getAttribute('aria-current')).toBeNull();
  });

  it('marks the current page', () => {
    renderHeader('participant', 'en', '/connect');
    expect(screen.getByTestId('nav-connect').getAttribute('aria-current')).toBe('page');
    expect(screen.getByTestId('nav-chat').getAttribute('aria-current')).toBeNull();
  });

  it('gives the approver a link to the console only', () => {
    renderHeader('approver', 'en', '/approver');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Console', '/approver'],
    ]);
    expect(links[0]!.getAttribute('aria-current')).toBe('page');
    expect(screen.getByTestId('app-home').getAttribute('href')).toBe('/approver');
  });

  it('is translated to Spanish', () => {
    renderHeader('participant', 'es');
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['Mis encuentros', 'Mi perfil', 'Conectar mi agente', 'Chat']);
  });
});
