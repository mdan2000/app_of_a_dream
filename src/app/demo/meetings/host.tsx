import { createContext } from 'react';
import { tableName } from '@/modules/demo/shakers';
import type { Mail } from './journey';
import type { Meeting } from './proposals';
import s from './host.module.css';
export const TestHost = createContext('');

function clock(at: string) {
  return new Date(at).toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid' });
}

function threadStatus(meeting: Meeting, last?: Mail) {
  if (meeting.status === 'Archived') return null;
  if (meeting.status === 'Closed' || meeting.status === 'Stopped') return meeting.status;
  if (meeting.status === 'Paused') return 'Organizer paused for review';
  if (!last) return 'No request recorded yet';
  if (last.pending === 'clarification')
    return 'Waiting for host clarification · ' + last.guests + ' guests';
  if (last.pending) return 'Processing host reply · ' + last.guests + ' guests';
  if (!last.fromHost) return 'Awaiting host confirmation for ' + last.guests + ' guests';
  if (last.phase === 'final') return null;
  const current = meeting.guests.filter(
    (g) => g.status !== 'Declined' && g.status !== 'Out',
  ).length;
  return current !== last.guests
    ? 'Update to ' + current + ' guests not sent yet'
    : 'Waiting for guest responses';
}

export function Host({ meeting }: { meeting?: Meeting }) {
  const rows = meeting?.mail ?? [];
  const archived = meeting?.status === 'Archived';
  const confirmed = rows.findLast((row) => row.confirmed);
  const subject = rows.find((row) => row.subject)?.subject;
  const status = meeting && threadStatus(meeting, rows.at(-1));
  return (
    <section className={s.mail} aria-label="Organizer email">
      <div className={s.subject}>
        <strong>{subject ?? 'Meeting · ' + tableName}</strong>
        <small>
          {archived
            ? 'Archive · text omitted'
            : meeting?.provider
              ? 'Test host · recorded excerpts'
              : 'Simulation · no email sent'}{' '}
          · Madrid time
        </small>
      </div>
      {(status || confirmed) && (
        <div className={s.status} role="status">
          {status && <span>{status}</span>}
          {confirmed && (
            <strong>
              {confirmed.phase === 'final' ? 'Final confirmation' : 'Last confirmed'} ·{' '}
              {confirmed.guests} guests at{' '}
              <time dateTime={confirmed.at}>{clock(confirmed.at)}</time>
            </strong>
          )}
        </div>
      )}
      {rows.map((entry, i) => (
        <article
          key={entry.at + i}
          data-host={entry.fromHost}
          data-final={entry.confirmed && entry.phase === 'final'}
        >
          <div>
            <b>{entry.fromHost ? 'Shakers host' : 'DEGE'}</b>
            <span>
              {entry.confirmed
                ? entry.phase === 'final'
                  ? 'Final reply'
                  : 'Confirmed'
                : entry.pending
                  ? 'Reply'
                  : entry.phase === 'initial'
                    ? 'Initial'
                    : 'Update'}{' '}
              · {entry.guests} guests
            </span>
            <time dateTime={entry.at}>{clock(entry.at)}</time>
          </div>
          <p>
            {entry.text ??
              (entry.fromHost
                ? 'Reply recorded. Text unavailable.'
                : 'Request recorded. Text unavailable.')}
          </p>
        </article>
      ))}
      {!status && !rows.length && <p>No correspondence recorded.</p>}
    </section>
  );
}
