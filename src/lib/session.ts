import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Role, Session } from '@/contracts/identity';

/**
 * Signed session cookie (W7, NFR4.4): `base64url(payload).base64url(HMAC-SHA256)`.
 * A browser-session cookie (no Max-Age) plus a 12 h `issuedAt` check: whichever ends first.
 */
export const SESSION_COOKIE = 'session';
export const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000;

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function signSession(session: Session, secret: string): string {
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

function isRole(value: unknown): value is Role {
  return value === 'participant' || value === 'approver';
}

export function verifySession(
  token: string | null | undefined,
  secret: string,
  now: number = Date.now(),
): Session | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, signature] = parts as [string, string];
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { subjectId, role, issuedAt } = data as Record<string, unknown>;
  if (typeof subjectId !== 'string' || !isRole(role) || typeof issuedAt !== 'number') return null;
  if (now - issuedAt > SESSION_MAX_AGE_MS || issuedAt - now > 60_000) return null;
  return { subjectId, role, issuedAt };
}

interface CookieOptions {
  secure: boolean;
}

export function sessionCookie(token: string, { secure }: CookieOptions): string {
  return [`${SESSION_COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', secure && 'Secure']
    .filter(Boolean)
    .join('; ');
}

export function clearSessionCookie({ secure }: CookieOptions): string {
  return [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    secure && 'Secure',
  ]
    .filter(Boolean)
    .join('; ');
}

export function readCookie(header: string | null | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        // A malformed percent sequence means an unusable cookie: treat it as absent (signed out).
        return null;
      }
    }
  }
  return null;
}

/** Reads and verifies the session from a request's Cookie header. */
export function sessionFromRequest(request: Request, secret: string): Session | null {
  return verifySession(readCookie(request.headers.get('cookie'), SESSION_COOKIE), secret);
}
