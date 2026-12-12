import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { AppHeader } from '@/components/app-header';
import { I18nProvider } from '@/components/i18n-provider';
import { currentLang, currentSession } from '@/lib/server-session';
import { demoMode } from '@/modules/demo/config';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Connect',
  description: 'Meet people you will click with. Your agent finds the group.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [lang, session] = await Promise.all([currentLang(), currentSession()]);
  return (
    <html lang={lang} className={jakarta.variable}>
      <body className="min-h-screen">
        <I18nProvider initialLang={lang}>
          <AppHeader role={session?.role ?? null} demo={demoMode()} />
          <main className="mx-auto w-full max-w-[680px] px-4 pt-6 pb-16 md:px-6 md:pt-10">
            {children}
          </main>
        </I18nProvider>
      </body>
    </html>
  );
}
