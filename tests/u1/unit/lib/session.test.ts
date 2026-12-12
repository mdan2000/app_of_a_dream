import { describe, expect, it } from 'vitest';
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_MS,
  clearSessionCookie,
  readCookie,
  sessionCookie,
  signSession,
  verifySession,
} from '@/lib/session';

const SECRET = 'a'.repeat(48);
const NOW = Date.UTC(2026, 11, 12, 10, 0, 0);

describe('session', () => {
  it('round-trips a signed session and preserves the role', () => {
    const token = signSession({ subjectId: 'p1', role: 'participant', issuedAt: NOW }, SECRET);
    expect(verifySession(token, SECRET, NOW + 1000)).toEqual({
      subjectId: 'p1',
      role: 'participant',
      issuedAt: NOW,
    });
    const approver = signSession(
      { subjectId: 'ana@team.test', role: 'approver', issuedAt: NOW },
      SECRET,
    );
    expect(verifySession(approver, SECRET, NOW)?.role).toBe('approver');
  });

  it('returns null for a tampered signature or payload', () => {
    const token = signSession({ subjectId: 'p1', role: 'participant', issuedAt: NOW }, SECRET);
    const [payload, signature] = token.split('.');
    expect(verifySession(`${payload}.${signature}x`, SECRET, NOW)).toBeNull();
    const forged = Buffer.from(
      JSON.stringify({ subjectId: 'p1', role: 'approver', issuedAt: NOW }),
    ).toString('base64url');
    expect(verifySession(`${forged}.${signature}`, SECRET, NOW)).toBeNull();
    expect(verifySession(token, 'b'.repeat(48), NOW)).toBeNull();
  });

  it('returns null when older than 12 hours', () => {
    const token = signSession({ subjectId: 'p1', role: 'participant', issuedAt: NOW }, SECRET);
    expect(verifySession(token, SECRET, NOW + SESSION_MAX_AGE_MS - 1)).not.toBeNull();
    expect(verifySession(token, SECRET, NOW + SESSION_MAX_AGE_MS + 1)).toBeNull();
  });

  it('returns null for malformed tokens', () => {
    for (const bad of ['', 'abc', 'a.b.c', '.', 'eyJ9.sig']) {
      expect(verifySession(bad, SECRET, NOW)).toBeNull();
    }
  });

  it('builds an HttpOnly SameSite=Lax session cookie with no Max-Age, Secure in production', () => {
    const dev = sessionCookie('tok', { secure: false });
    expect(dev).toContain(`${SESSION_COOKIE}=tok`);
    expect(dev).toContain('HttpOnly');
    expect(dev).toContain('SameSite=Lax');
    expect(dev).toContain('Path=/');
    expect(dev).not.toMatch(/Max-Age|Expires/);
    expect(dev).not.toContain('Secure');
    expect(sessionCookie('tok', { secure: true })).toContain('Secure');
    expect(clearSessionCookie({ secure: false })).toContain('Max-Age=0');
  });

  it('reads a cookie from a Cookie header', () => {
    expect(readCookie('a=1; session=xyz; lang=es', 'session')).toBe('xyz');
    expect(readCookie('a=1', 'session')).toBeNull();
    expect(readCookie(null, 'session')).toBeNull();
  });
});

describe('readCookie with a malformed value (review R-01)', () => {
  it('returns null instead of throwing on a bad percent sequence', () => {
    expect(readCookie('sid=%E0%A4%A', 'sid')).toBeNull();
  });

  it('still reads a well-formed encoded value', () => {
    expect(readCookie('a=1; sid=x%20y', 'sid')).toBe('x y');
  });
});
