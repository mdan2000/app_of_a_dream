/**
 * Demo mode (DEMO_MODE=true): the second deployment that plays the whole agent-to-agent story
 * automatically. The real deployment never sets it, so none of this runs there.
 */
import { timingSafeEqual } from 'node:crypto';

type Env = Record<string, string | undefined>;

export function demoMode(env: Env = process.env): boolean {
  return env.DEMO_MODE === 'true';
}

/** The one real person in the demo: their own agent (Muse) talks to us; everyone else is simulated. */
export function demoPerson(env: Env = process.env): { email: string; name: string } | null {
  const email = env.DEMO_PERSON_EMAIL?.trim().toLowerCase();
  if (!email) return null;
  const local = email.split('@')[0]!;
  return {
    email,
    name: env.DEMO_PERSON_NAME?.trim() || local.charAt(0).toUpperCase() + local.slice(1),
  };
}

/** How long the run waits for the real person's agent to answer an email before moving on. */
export function personWaitMs(env: Env = process.env): number {
  const seconds = Number(env.DEMO_PERSON_WAIT_SECONDS);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 90_000;
}

/** The cookie that lets a browser into the control room (set by /demo/enter?key=...). */
export const DEMO_COOKIE = 'demo_key';

/**
 * Only people with the team key (DEMO_CONTROL_KEY, 16+ characters) may use the control room.
 * Without a key set, nobody can: the demo site is closed rather than open.
 */
export function demoKeyMatches(given: string | null | undefined, env: Env = process.env): boolean {
  const key = env.DEMO_CONTROL_KEY?.trim();
  if (!key || key.length < 16 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Control room check: is real email set up on this deployment? Never the key itself. */
export function emailSetup(env: Env = process.env): { configured: boolean; sender: string | null } {
  const key = env.BREVO_API_KEY?.trim();
  const sender = env.EMAIL_FROM?.trim() || null;
  return { configured: Boolean(key && sender), sender };
}

export function rehearsal() {
  return (
    process.env.NODE_ENV === 'development' &&
    demoMode() &&
    process.env.LOCAL_REHEARSAL === 'true' &&
    process.env.LLM_MODE === 'fake'
  );
}
