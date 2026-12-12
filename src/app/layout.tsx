import type { Metadata } from 'next';
import { AppHeader } from '@/components/app-header';
import { I18nProvider } from '@/components/i18n-provider';
import { currentLang, currentSession } from '@/lib/server-session';
import './globals.css';

export const metadata: Metadata = {
  title: 'Connect',
  description: 'Meet people you will click with. Your agent finds the group.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [lang, session] = await Promise.all([currentLang(), currentSession()]);
  return (
    <html lang={lang}>
      <body className="min-h-screen">
        <I18nProvider initialLang={lang}>
          <AppHeader role={session?.role ?? null} />
          <main className="mx-auto w-full max-w-[640px] px-4 py-6 md:px-6">{children}</main>
        </I18nProvider>
      </body>
    </html>
  );
}
