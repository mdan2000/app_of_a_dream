'use client';
import { useEffect, useState } from 'react';
import type { State } from '@/components/demo/control-room';
import pacing from '@/modules/demo/pacing.json';
import { FOUNDER_TABLE } from '@/modules/demo/people';
import styles from './live.module.css';
import { summary } from '@/modules/demo/metrics';

export function Live() {
  const [snapshot, setSnapshot] = useState<State>({ run: null, events: [] });
  const [connected, setConnected] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const res = await fetch('/api/demo/tick', { cache: 'no-store' });
        if (!res.ok) throw Error();
        const data: State = await res.json();
        if (alive) {
          setSnapshot(data);
          setConnected(true);
        }
      } catch {
        if (alive) setConnected(false);
      }
      if (alive) timer = setTimeout(refresh, pacing.viewRefreshMs);
    }
    void refresh();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  const { run, events } = snapshot;
  const stats = summary(events);
  const roster =
    events
      .find((e) => e.kind === 'group')
      ?.title.split(': ')[1]
      ?.split(', ') ?? [];
  const lastMail = events.findLast((e) => e.kind === 'email' && e.actor === 'dege');
  const changed = events.findLastIndex((e) => e.kind === 'update');
  const declines = events.filter((e) => e.kind === 'no').map((e) => e.actor.slice(6));
  const accepted = events
    .slice(changed + 1)
    .filter((e) => e.kind === 'yes')
    .map((e) => e.actor.slice(6));
  const profile = events.find((e) => e.kind === 'profile');
  const venue = events.filter((e) => e.kind === 'venue');
  const brief = profile?.body
    ?.split('\n')
    .find((line) => line.startsWith('Interests: '))
    ?.slice(11);
  const history = events.filter(
    (e) =>
      !['start', 'matching', 'group'].includes(e.kind) &&
      !(e.kind === 'after_confirmation' && stats.afterConfirmation === stats.reply) &&
      e.actor !== 'email' &&
      e.kind !== 'meeting',
  );
  const headline = stats.confirmed
    ? 'Dinner confirmed'
    : run?.step === 'done'
      ? 'Dinner declined'
      : run?.step === 'failed'
        ? 'Matching stopped'
        : roster.length
          ? roster.length - declines.length + ' at the table'
          : profile
            ? 'Finding a group'
            : stats.mcp !== null
              ? 'Receiving Alex’s profile'
              : events.some((e) => e.kind === 'guide')
                ? 'Guide opened'
                : 'Waiting for Instinct';
  return (
    <div className={styles.stage}>
      <div className={styles.wrap}>
        <header>
          <b>
            <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
              <path
                fill="currentColor"
                fillRule="evenodd"
                d="M2 3h12a13 13 0 1 1 0 26H2V3Zm6 6v14h6a7 7 0 0 0 0-14Zm4 3h5v8h-5z"
              />
            </svg>{' '}
            DEGE
          </b>
          <span>Madrid · {run?.runId.slice(-6)}</span>
          <small role="status">
            {connected === null ? 'Connecting' : connected ? '● Live' : 'Offline · retrying'}
          </small>
        </header>
        <h1>{headline}</h1>
        {run?.step === 'deciding' &&
          !run.directMcp &&
          !events.some(
            (e) => e.kind === 'signal' || (e.kind === 'check' && e.at > (lastMail?.at ?? '')),
          ) &&
          run.round === 0 && (
            <p>Invitation ready · Gmail signal subject DEGE-{run.runId.slice(-6).toUpperCase()}</p>
          )}
        <div className={styles.flow}>
          <strong>✳ Instinct</strong>
          <span>Alex</span>
          <i />
          MCP
          <i />
          <strong>DEGE</strong>
        </div>
        {stats.profile !== null && (
          <p>
            Profile ready · {stats.profile}s from{' '}
            {stats.clock === 'whatsapp' ? 'WhatsApp' : stats.clock}
            {stats.confirmation !== null && ' · Confirmed in ' + stats.confirmation + 's'}
            {stats.signalToRead !== null && ' · Gmail to MCP ' + stats.signalToRead + 's'}
            {stats.afterConfirmation !== null
              ? ' · WhatsApp result in ' + stats.afterConfirmation + 's'
              : stats.reply !== null && ' · First reply in ' + stats.reply + 's'}
          </p>
        )}
        {brief && <p className={styles.brief}>{brief}</p>}
        {profile?.body && (
          <details open={!roster.length}>
            <summary>Alex’s profile</summary>
            <pre>{profile.body}</pre>
          </details>
        )}
        {roster.length > 0 && (
          <>
            <h2>Participants · Alex via MCP · others simulated</h2>
            <div className={styles.roster}>
              {roster.map((name) => (
                <div key={name} data-out={declines.includes(name)}>
                  <b>{name}</b>
                  <small>
                    {declines.includes(name) ? 'Out' : accepted.includes(name) ? '✓ In' : 'Pending'}
                  </small>
                </div>
              ))}
            </div>
            <details>
              <summary>Why this group?</summary>
              {FOUNDER_TABLE.filter(
                (p) => roster.includes(p.name) && !declines.includes(p.name),
              ).map((p) => (
                <article key={p.name}>
                  <b>{p.name}</b>
                  <div>
                    {p.interestsGoals}.<p>Can share · {p.helpWith}</p>
                  </div>
                </article>
              ))}
            </details>
          </>
        )}
        {venue.length > 0 && (
          <details>
            <summary>Restaurant inbox · simulated · {venue.length} messages</summary>
            {venue.map((v) => (
              <article key={v.eventId}>
                <b>{v.title}</b>
                <p>{v.body}</p>
              </article>
            ))}
          </details>
        )}
        {lastMail && (
          <details>
            <summary>{lastMail.title.replace('Simulated inbox: ', '')}</summary>
            <pre>{lastMail.body}</pre>
          </details>
        )}
        <h2>Activity · latest first</h2>
        {history.length === 0 && <p>No agent activity yet.</p>}
        {history
          .slice()
          .reverse()
          .map((e) => (
            <article key={e.eventId}>
              <time>
                {new Date(e.at).toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid' })}
              </time>
              <div>
                {e.kind === 'guide' ? 'DEGE guide requested' : e.title}
                {e.body && e.kind !== 'profile' && (
                  <details>
                    <summary>Details</summary>
                    <pre>{e.body}</pre>
                  </details>
                )}
              </div>
            </article>
          ))}
      </div>
    </div>
  );
}
