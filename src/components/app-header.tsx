'use client';

import { useI18n } from './i18n-provider';

/** App name on the left, EN | ES toggle on the right, on every screen. */
export function AppHeader({ signedIn = false }: { signedIn?: boolean }) {
  const { lang, setLang, t } = useI18n();

  const signOut = async () => {
    await fetch('/api/auth/sign-out', { method: 'POST' });
    // A full reload on purpose: the server layout must re-read the cleared session cookie.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/');
  };

  return (
    <header className="flex items-center justify-between border-b border-border px-4 py-3 md:px-6">
      <span className="text-lg font-semibold">{t('app.name')}</span>
      <div className="flex items-center gap-2">
        {signedIn && (
          <button
            type="button"
            data-testid="sign-out"
            className="text-sm underline"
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
    </header>
  );
}
