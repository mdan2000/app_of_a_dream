'use client';

import { usePathname } from 'next/navigation';
import type { MessageKey } from '@/lib/i18n';
import { useI18n } from './i18n-provider';
import { LogoMark } from './ui/icons';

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

/** Demo mode only: the control room. */
const DEMO_ITEM: NavItem = { id: 'demo', href: '/demo', label: 'nav.demo', match: '/demo' };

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
export function AppHeader({ role = null, demo = false }: { role?: Role; demo?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const pathname = usePathname() ?? '/';
  const items = role ? [...NAV[role], ...(demo && role === 'approver' ? [DEMO_ITEM] : [])] : [];

  const signOut = async () => {
    await fetch('/api/auth/sign-out', { method: 'POST' });
    // A full reload on purpose: the server layout must re-read the cleared session cookie.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/');
  };

  return (
    <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[680px] items-center justify-between gap-3 px-4 py-2.5 md:px-6">
        <a
          href={role ? HOME[role] : '/'}
          data-testid="app-home"
          className="-ml-1 inline-flex min-h-11 items-center gap-2.5 rounded-xl px-1 text-lg font-extrabold tracking-tight focus-visible:outline-2 focus-visible:outline-ring"
        >
          <LogoMark />
          {t('app.name')}
        </a>
        <div className="flex items-center gap-1.5">
          {role && (
            <button
              type="button"
              data-testid="sign-out"
              className="min-h-11 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              onClick={signOut}
            >
              {t('signOut')}
            </button>
          )}
          <div
            role="group"
            aria-label={t('lang.toggle')}
            className="flex rounded-full border border-border bg-card p-0.5"
          >
            {(['en', 'es'] as const).map((code) => (
              <button
                key={code}
                type="button"
                data-testid={`lang-${code}`}
                aria-pressed={lang === code}
                onClick={() => setLang(code)}
                className={`min-h-10 min-w-10 rounded-full px-2.5 text-xs font-bold transition-colors ${
                  lang === code
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
      {items.length > 0 && (
        <nav
          aria-label={t('nav.label')}
          className="mx-auto max-w-[680px] overflow-x-auto px-4 pb-2.5 md:px-6"
        >
          <ul className="flex gap-1.5 whitespace-nowrap">
            {items.map((item) => {
              const current = isCurrent(item, pathname);
              return (
                <li key={item.id}>
                  <a
                    href={item.href}
                    data-testid={`nav-${item.id}`}
                    aria-current={current ? 'page' : undefined}
                    className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-semibold transition-colors ${
                      current
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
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
