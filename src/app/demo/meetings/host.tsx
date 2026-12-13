import { createContext } from 'react';
import { tableName } from '@/modules/demo/shakers';
import type { Meeting } from './proposals';
import type { Mail } from './journey';
import s from './host.module.css';
export const TestHost = createContext('');

export function Host({ meeting, phase }: { meeting?: Meeting; phase?: Mail['phase'] }) {
  const rows = (meeting?.mail ?? []).filter((entry) => !phase || phase === entry.phase);
  const last = rows.at(-1);
  const archived = meeting?.status === 'Archived';
  const stopped = archived || meeting?.status === 'Closed' || meeting?.status === 'Stopped';
  const waiting =
    !stopped &&
    meeting &&
    (!last
      ? 'No request recorded yet.'
      : !last.fromHost
        ? 'Waiting for the host’s reply.'
        : last.phase === 'initial' && !phase
          ? 'Headcount update not sent yet.'
          : null);
  return (
    <section className={s.mail} aria-label="Organizer email">
      <div className={s.subject}>
        <strong>Subject (meeting title) · {tableName}</strong>
        <small>
          {archived
            ? 'Archive · text omitted'
            : meeting?.provider
              ? 'Test host · recorded excerpts'
              : 'Simulation · no email sent'}{' '}
          · Madrid time
        </small>
      </div>
      {rows.map((entry, i) => (
        <article key={entry.at + i} data-host={entry.fromHost}>
          <div>
            <b>{entry.fromHost ? 'Shakers host' : 'DEGE'}</b>
            <span>
              {entry.phase === 'initial' ? 'Initial' : 'Update'} · {entry.guests} guests
            </span>
            <time dateTime={entry.at}>
              {new Date(entry.at).toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid' })}
            </time>
          </div>
          <p>
            {entry.text ??
              (entry.fromHost
                ? 'Reply recorded. Text unavailable.'
                : 'Request recorded. Text unavailable.')}
          </p>
        </article>
      ))}
      {waiting ? <p role="status">{waiting}</p> : !last && <p>No correspondence recorded.</p>}
    </section>
  );
}
