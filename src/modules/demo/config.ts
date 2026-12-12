/**
 * Demo mode (DEMO_MODE=true): the second deployment that plays the whole agent-to-agent story
 * automatically. The real deployment never sets it, so none of this runs there.
 */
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
