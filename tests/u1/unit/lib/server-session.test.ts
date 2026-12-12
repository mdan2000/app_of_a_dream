import { describe, expect, it, vi } from 'vitest';

const redirect = vi.fn((path: string) => {
  throw new Error(`redirect:${path}`);
});
vi.mock('next/navigation', () => ({ redirect: (path: string) => redirect(path) }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const { signInAgainIfMissing } = await import('@/lib/server-session');
const { NotFound } = await import('@/lib/errors');

describe('signInAgainIfMissing', () => {
  it('sends a session whose participant no longer exists back to sign in', () => {
    expect(() => signInAgainIfMissing(new NotFound('Participant not found'))).toThrow('redirect:/');
    expect(redirect).toHaveBeenCalledWith('/');
  });

  it('passes any other error on unchanged', () => {
    redirect.mockClear();
    const boom = new Error('db down');
    expect(() => signInAgainIfMissing(boom)).toThrow(boom);
    expect(redirect).not.toHaveBeenCalled();
  });
});
