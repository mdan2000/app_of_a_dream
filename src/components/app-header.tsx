'use client';

import { usePathname } from 'next/navigation';
import type { MessageKey } from '@/lib/i18n';
import { useI18n } from './i18n-provider';

type Role = 'participant' | 'approver' | null;

interface NavItem {
  id: string;
  href: string;
  label: MessageKey;
  /** The path that marks this item as the current page. */
  match: string;
  /** Only the exact path counts (so /me is not current on /me/profile). */
  exact?: boolean;
}

const NAV: Record<'participant' | 'approver', NavItem[]> = {
  participant: [
    { id: 'meetings', href: '/me', label: 'nav.meetings', match: '/me', exact: true },
    { id: 'profile', href: '/me/profile', label: 'nav.profile', match: '/me/profile' },
    { id: 'connect', href: '/connect', label: 'nav.connect', match: '/connect' },
    { id: 'chat', href: '/chat', label: 'nav.chat', match: '/chat' },
  ],
  approver: [{ id: 'console', href: '/approver', label: 'nav.console', match: '/approver' }],
};

const HOME: Record<'participant' | 'approver', string> = {
  participant: '/me',
  approver: '/approver',
};

function isCurrent(item: NavItem, pathname: string): boolean {
  if (pathname === item.match) return true;
  return !item.exact && pathname.startsWith(`${item.match}/`);
}

/**
 * App name (to the person's home), main navigation for the signed-in role, Sign out and the
 * EN | ES toggle, on every screen. Signed out: no navigation, the name leads to sign-in (S1).
 */
export function AppHeader({ role = null }: { role?: Role }) {
  const { lang, setLang, t } = useI18n();
  const pathname = usePathname() ?? '/';
  const items = role ? NAV[role] : [];

  const signOut = async () => {
    await fetch('/api/auth/sign-out', { method: 'POST' });
    // A full reload on purpose: the server layout must re-read the cleared session cookie.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/');
  };

  return (
    <header className="border-b border-border">
      <div className="flex items-center justify-between px-4 py-3 md:px-6">
        <a href={role ? HOME[role] : '/'} data-testid="app-home" className="text-lg font-semibold">
          {t('app.name')}
        </a>
        <div className="flex items-center gap-2">
          {role && (
            <button
              type="button"
              data-testid="sign-out"
              className="min-h-11 px-2 text-sm underline"
              onClick={signOut}
            >
              {t('signOut')}
            </button>
          )}
          <div
            role="group"
            aria-label={t('lang.toggle')}
            className="flex rounded-md border border-border"
          >
            {(['en', 'es'] as const).map((code) => (
              <button
                key={code}
                type="button"
                data-testid={`lang-${code}`}
                aria-pressed={lang === code}
                onClick={() => setLang(code)}
                className={`min-h-11 px-3 text-sm ${lang === code ? 'bg-primary text-primary-foreground' : ''}`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
      {items.length > 0 && (
        <nav aria-label={t('nav.label')} className="overflow-x-auto px-4 md:px-6">
          <ul className="flex gap-1 whitespace-nowrap">
            {items.map((item) => {
              const current = isCurrent(item, pathname);
              return (
                <li key={item.id}>
                  <a
                    href={item.href}
                    data-testid={`nav-${item.id}`}
                    aria-current={current ? 'page' : undefined}
                    className={`inline-flex min-h-11 items-center border-b-2 px-3 text-sm ${
                      current
                        ? 'border-primary font-semibold'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {t(item.label)}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
