import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { headers } from 'next/headers';
import Link from 'next/link';
import { agentGatewayEnabled } from '@/modules/agent-gateway/config';
import { demoMode } from '@/modules/demo/config';
import { Composer } from './composer';
import { guideUrl, whatsappNumber, type ConnectMode } from './message';
import './shell.css';
import styles from './start.module.css';

export const dynamic = 'force-dynamic';

const inter = Inter({
  subsets: ['latin'],
  axes: ['opsz'],
  variable: '--font-dege',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'DEGE: connect your personal agent',
  description:
    'Send one message to your personal agent. DEGE arranges a small in-person meetup around what you need and what you can offer.',
};

/** The site's public origin for the links in the draft: APP_ORIGIN, else this request's own. */
async function siteOrigin(): Promise<string> {
  const configured = process.env.APP_ORIGIN?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // A malformed APP_ORIGIN falls back to the request's own origin.
    }
  }
  const h = await headers();
  const host = h.get('host') ?? '';
  const proto = h.get('x-forwarded-proto') === 'http' ? 'http' : 'https';
  // The host ends up inside a message people send on, so only a plain host name is accepted.
  return /^[a-z0-9.-]+(:\d{1,5})?$/i.test(host) ? `${proto}://${host}` : 'https://localhost';
}

function Mark() {
  return (
    <svg viewBox="0 0 52 44" aria-hidden="true" focusable="false" className={styles.mark}>
      <ellipse cx="26" cy="22" rx="24" ry="11" transform="rotate(-38 26 22)" />
      <ellipse cx="26" cy="22" rx="24" ry="11" transform="rotate(38 26 22)" />
      <circle cx="26" cy="22" r="3" />
    </svg>
  );
}

/** The promise and the sequence, told for the way a person can actually join right now. */
const COPY: Record<'agent' | 'direct', { first: string; lede: string; steps: [string, string][] }> =
  {
    agent: {
      first: 'Send one message.',
      lede: 'DEGE arranges small in-person meetups around what each person needs and what they can offer. Your personal agent speaks for you, so there is no profile to fill in.',
      steps: [
        [
          'Your agent introduces you',
          'It reads DEGE’s guide and describes you from what it already knows. It asks you only for what it cannot estimate, such as your city.',
        ],
        [
          'DEGE forms a small group',
          'It groups people in your city by what they are looking for, when they are free and what they want to spend.',
        ],
        [
          'You get an invitation',
          'It says who is coming, where and when. Your agent can answer for you, or you can answer yourself.',
        ],
      ],
    },
    direct: {
      first: 'Answer five questions.',
      lede: 'DEGE arranges small in-person meetups around what each person needs and what they can offer. A short chat is all it needs from you.',
      steps: [
        [
          'You introduce yourself',
          'DEGE asks five quick questions in a short chat. It takes about two minutes.',
        ],
        [
          'DEGE forms a small group',
          'It groups people in your city by what they are looking for, when they are free and what they want to spend.',
        ],
        ['You get an invitation', 'It says who is coming, where and when. You answer yes or no.'],
      ],
    },
  };

/** Outside demo mode an agent needs the person's one-time code, which only sign-in gives. */
function SignInPath({ mode }: { mode: Exclude<ConnectMode, 'open'> }) {
  if (mode === 'paused') {
    return (
      <section className={styles.composer} aria-labelledby="start-path">
        <h2 id="start-path" className={styles.legend}>
          Agent connections are paused
        </h2>
        <p className={styles.pathText}>
          Sign in and talk to DEGE directly instead: five quick questions, about two minutes.
        </p>
        <Link className={styles.primary} href="/" prefetch={false}>
          Sign in
        </Link>
      </section>
    );
  }
  return (
    <section className={styles.composer} aria-labelledby="start-path">
      <h2 id="start-path" className={styles.legend}>
        Connect your agent
      </h2>
      <ol className={styles.path}>
        <li>Sign in.</li>
        <li>
          Choose your agent. DEGE shows a message with your one-time code, which works for 30
          minutes.
        </li>
        <li>
          Paste the message into a chat with your agent. It introduces you from what it already
          knows.
        </li>
      </ol>
      <Link className={styles.primary} href="/" prefetch={false}>
        Sign in to get your code
      </Link>
      <p className={styles.notice}>The code is personal, so this step needs you signed in.</p>
    </section>
  );
}

/**
 * Public landing for people arriving with a personal agent (Instinct, Muse or another one).
 * /connect is the signed-in "Connect your agent" screen (S2), so this lives at /start.
 */
export default async function StartPage() {
  const origin = await siteOrigin();
  const mode: ConnectMode = demoMode() ? 'open' : agentGatewayEnabled() ? 'code' : 'paused';
  const copy = COPY[mode === 'paused' ? 'direct' : 'agent'];

  return (
    <div data-dege-start className={`${inter.variable} ${styles.page}`}>
      <header className={styles.bar}>
        <p className={styles.brand}>
          <Mark />
          DEGE
        </p>
        <Link className={styles.barLink} href="/" prefetch={false}>
          Sign in
        </Link>
      </header>

      <div className={styles.hero}>
        <h1 className={styles.title}>
          <span>{copy.first}</span> <span className={styles.accent}>Meet the right few.</span>
        </h1>

        <p className={styles.lede}>{copy.lede}</p>

        {mode === 'open' ? (
          <Composer
            origin={origin}
            numbers={{
              instinct: whatsappNumber(process.env.NEXT_PUBLIC_INSTINCT_WHATSAPP),
              muse: whatsappNumber(process.env.NEXT_PUBLIC_MUSE_WHATSAPP),
            }}
          />
        ) : (
          <SignInPath mode={mode} />
        )}

        {mode !== 'paused' && (
          <div className={styles.aside}>
            <section>
              <h2>What your agent shares</h2>
              <p>
                DEGE asks it for six things: what you are into and hope to find, how comfortable you
                are meeting strangers, the group size you like, when you are free, your budget for a
                meetup and your city.
              </p>
            </section>
            <section>
              <h2>No personal agent?</h2>
              <p>
                <Link href="/" prefetch={false}>
                  Sign in
                </Link>{' '}
                and talk to DEGE directly: five quick questions, about two minutes.
              </p>
            </section>
            {mode === 'open' && (
              <p className={styles.demo}>
                This is a demo. The other guests and the venue are simulated.
              </p>
            )}
          </div>
        )}
      </div>

      <section className={styles.next} aria-labelledby="start-next">
        <div className={styles.nextInner}>
          <h2 id="start-next">What happens next</h2>
          <ol className={styles.steps}>
            {copy.steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <footer className={styles.foot}>
        <p>DEGE. Small in-person meetups, arranged between agents.</p>
        <nav aria-label="More">
          <Link href="/" prefetch={false}>
            Sign in
          </Link>
          {mode === 'open' && <a href={guideUrl('')}>Guide for agents</a>}
        </nav>
      </footer>
    </div>
  );
}
