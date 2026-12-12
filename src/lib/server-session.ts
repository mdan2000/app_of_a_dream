import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Session } from '@/contracts/identity';
import { runtimeConfig } from './config';
import { NotFound } from './errors';
import { LANG_COOKIE, parseLang, type Lang } from './i18n';
import { SESSION_COOKIE, verifySession } from './session';

/** Server components: the verified session from the signed cookie, or null (W7). */
export async function currentSession(): Promise<Session | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value, runtimeConfig().sessionSecret);
}

export async function currentLang(): Promise<Lang> {
  const store = await cookies();
  return parseLang(store.get(LANG_COOKIE)?.value);
}

/**
 * For `.catch()` on the signed-in participant's own record: a valid cookie whose participant no
 * longer exists (deleted, demo data reset) goes back to S1 instead of an error page.
 */
export function signInAgainIfMissing(error: unknown): never {
  if (error instanceof NotFound) redirect('/');
  throw error;
}

/** Signed-out (or wrong role) users go to S1. */
export async function requireRole(role: Session['role']): Promise<Session> {
  const session = await currentSession();
  if (!session || session.role !== role) redirect('/');
  return session;
}
