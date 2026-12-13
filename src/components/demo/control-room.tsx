'use client';

/**
 * The demo control room: one Start button, then the run plays by itself. The page asks the
 * server to take the next step every 2 s (Vercel functions are short), and shows every message
 * between the agents, DEGE and the place as a live timeline.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  CalendarIcon,
  ChatIcon,
  CheckIcon,
  HeartIcon,
  LinkIcon,
  PinIcon,
  SparklesIcon,
  UsersIcon,
} from '@/components/ui/icons';

interface TimelineEvent {
  eventId: string;
  at: string;
  actor: string;
  kind: string;
  title: string;
  body: string | null;
}
export interface State {
  run: { runId: string; step: string; directMcp?: boolean; round: number } | null;
  events: TimelineEvent[];
}

const TICK_MS = 2_000;
const PROMPT = 'I want to go to a meeting from D.E.G.eneration';

const STAGES: Array<{ step: string[]; label: string }> = [
  { step: ['await_profile'], label: 'Agent fills profile' },
  { step: ['matching'], label: 'Groups' },
  { step: ['booking', 'venue_reply'], label: 'Place booked' },
  { step: ['deciding'], label: 'Agents decide' },
  { step: ['confirmed', 'meeting'], label: 'Confirmed' },
  { step: ['done'], label: 'Met!' },
];

function stageIndex(step: string | undefined): number {
  if (!step) return -1;
  return STAGES.findIndex((s) => s.step.includes(step));
}

function look(event: TimelineEvent): { icon: React.ReactNode; tone: string } {
  if (event.kind === 'error') return { icon: '!', tone: 'bg-destructive-soft text-destructive' };
  if (event.kind === 'no') return { icon: '✕', tone: 'bg-destructive-soft text-destructive' };
  if (event.kind === 'yes')
    return { icon: <CheckIcon className="size-4" />, tone: 'bg-success-soft text-success' };
  if (event.kind === 'email')
    return { icon: <ChatIcon className="size-4" />, tone: 'bg-warning-soft text-warning' };
  if (event.kind === 'venue')
    return { icon: <PinIcon className="size-4" />, tone: 'bg-accent-soft text-accent-foreground' };
  if (event.kind === 'group' || event.kind === 'matching')
    return { icon: <UsersIcon className="size-4" />, tone: 'bg-primary-soft text-primary' };
  if (event.kind === 'meeting')
    return { icon: <HeartIcon className="size-4" />, tone: 'bg-accent text-white' };
  if (event.kind === 'confirmed' || event.kind === 'booked')
    return {
      icon: <CalendarIcon className="size-4" />,
      tone: 'bg-primary text-primary-foreground',
    };
  if (event.actor.startsWith('agent:'))
    return { icon: <LinkIcon className="size-4" />, tone: 'bg-primary-soft text-primary' };
  return { icon: <SparklesIcon className="size-4" />, tone: 'bg-muted text-muted-foreground' };
}

export function ControlRoom({
  initial,
  email = { configured: true, sender: null },
}: {
  initial: State;
  email?: { configured: boolean; sender: string | null };
}) {
  const [state, setState] = useState<State>(initial);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const inFlight = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);

  const call = useCallback(async (method: 'GET' | 'POST') => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const response = await fetch('/api/demo/tick', { method, cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setState((await response.json()) as State);
      setError(null);
    } catch {
      setError('Lost contact with the server; retrying…');
    } finally {
      inFlight.current = false;
    }
  }, []);

  const running = state.run !== null && !['done', 'failed'].includes(state.run.step);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void call('POST'), TICK_MS);
    return () => clearInterval(timer);
  }, [running, call]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [state.events.length]);

  async function start() {
    setStarting(true);
    try {
      const response = await fetch('/api/demo/start', { method: 'POST' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await call('GET');
    } catch {
      setError('Could not start the demo.');
    } finally {
      setStarting(false);
    }
  }

  const current = stageIndex(state.run?.step);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-widest text-accent uppercase">Live demo</p>
          <h1 className="text-3xl font-extrabold tracking-tight">Control room</h1>
        </div>
        <Button data-testid="demo-start" onClick={() => void start()} disabled={starting}>
          {state.run ? 'Reset and start again' : 'Start the demo'}
        </Button>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5">
        <p className="text-sm font-semibold text-muted-foreground">
          Anyone sends one message to their own agent (Muse, or another), with their own email:
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="flex-1 rounded-xl bg-primary px-4 py-3 text-lg font-bold text-primary-foreground">
            “{PROMPT}”
          </p>
          <Button
            variant="outline"
            onClick={() => {
              void navigator.clipboard?.writeText(PROMPT).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </section>

      <p
        data-testid="demo-email-setup"
        className={`rounded-xl px-4 py-3 text-sm font-semibold ${
          email.configured ? 'bg-success-soft text-success' : 'bg-destructive-soft text-destructive'
        }`}
      >
        {email.configured
          ? `Real email is on: DEGE sends from ${email.sender}.`
          : 'Real email is off on this deployment: BREVO_API_KEY or EMAIL_FROM is missing for Production. Set both, then redeploy.'}
      </p>

      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="Progress">
        {STAGES.map((stage, i) => (
          <li
            key={stage.label}
            aria-current={i === current ? 'step' : undefined}
            className={`rounded-xl px-2 py-2 text-center text-xs font-bold ${
              i < current || state.run?.step === 'done'
                ? 'bg-success-soft text-success'
                : i === current
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground'
            }`}
          >
            {stage.label}
          </li>
        ))}
      </ol>

      {error && (
        <p role="alert" className="rounded-xl bg-destructive-soft p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <section aria-label="Timeline" aria-live="polite" className="space-y-2">
        {state.events.length === 0 && (
          <p className="rounded-2xl border-2 border-dashed border-border p-8 text-center text-muted-foreground">
            Press “Start the demo”, then send the message to Muse.
          </p>
        )}
        {state.events.map((event) => {
          const { icon, tone } = look(event);
          return (
            <article
              key={event.eventId}
              className="flex gap-3 rounded-2xl border border-border bg-card p-4"
            >
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold ${tone}`}
              >
                {icon}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-bold">{event.title}</h2>
                  <time className="text-xs text-muted-foreground" dateTime={event.at}>
                    {new Date(event.at).toLocaleTimeString('en-GB')}
                  </time>
                </div>
                {event.body &&
                  (event.kind === 'email' ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">
                        Read the email
                      </summary>
                      <pre className="mt-2 rounded-xl bg-muted p-3 font-sans text-sm whitespace-pre-wrap">
                        {event.body.replace(/https?:\/\/\S+\/a\/\S+/g, '[answer link]')}
                      </pre>
                    </details>
                  ) : (
                    <p className="mt-1 text-sm whitespace-pre-wrap text-muted-foreground">
                      {event.body}
                    </p>
                  ))}
              </div>
            </article>
          );
        })}
        {running && state.run?.step === 'await_profile' && (
          <p className="text-center text-sm font-semibold text-muted-foreground">
            Waiting for a personal agent…
          </p>
        )}
        {running && state.run?.step === 'deciding' && (
          <p className="text-center text-sm font-semibold text-muted-foreground">
            Agents are reading DEGE’s email…
          </p>
        )}
        <div ref={endRef} />
      </section>
    </div>
  );
}
