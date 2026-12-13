'use client';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import panel from './thread.module.css';
import { Avatar, withdrew, type Guest } from './portrait';
import { introductions } from './introductions';
import { onboardedAt, transcript, type Line } from './exchange';
import type { Meeting } from './proposals';

const clock = (at: string) =>
  new Date(at).toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid' });

function Check() {
  return (
    <svg className={panel.check} viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.6 6.4 5 8.7 9.5 3.6" />
    </svg>
  );
}
function Cross() {
  return (
    <svg className={panel.cross} viewBox="0 0 12 12" aria-hidden="true">
      <path d="M3 3 9 9M9 3 3 9" />
    </svg>
  );
}
function Towards({ lost = false }: { lost?: boolean }) {
  return (
    <svg viewBox="0 0 20 8" width="20" height="8" aria-hidden="true" data-lost={lost}>
      <path d="M1 4H14" strokeDasharray={lost ? '2 3' : undefined} />
      <polygon points="19,4 13,1 13,7" />
    </svg>
  );
}

// The same key for the same record on every poll, so open invitation details
// and arrival animations survive new messages and the MCP details toggle.
function keys(lines: Line[]) {
  const seen = new Map<string, number>();
  return lines.map((line) => {
    const base =
      line.kind === 'message'
        ? line.entry.at + line.entry.text
        : line.kind === 'step' || line.kind === 'milestone'
          ? line.at + line.text
          : line.kind === 'section'
            ? line.title
            : line.kind;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count ? base + '#' + count : base;
  });
}

export function Thread({
  meeting,
  guest,
  round,
  dismiss,
}: {
  dismiss?: () => void;
  meeting: Meeting;
  guest: Guest;
  round: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reading, read] = useState(!!dismiss);
  useEffect(() => {
    if (!reading) return;
    dialog.current?.showModal();
    const log = dialog.current?.querySelector('[role=log]');
    if (log && follow.current) log.scrollTop = log.scrollHeight;
  }, [reading]);
  const [technical, toggle] = useState(false);
  const showSources = !dismiss || technical;
  const stream = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const alex = guest.name === 'Alex';
  const archived = meeting.status === 'Archived';
  const agent = alex ? 'Instinct' : guest.name + '’s agent';
  const entries = (meeting.threads?.[guest.name] ?? []).filter((e) => e.version <= round + 1);
  const lines = transcript(
    entries.filter((e) => technical || !e.technical),
    { name: guest.name, agent, alex, archived, status: guest.status },
  );
  const ids = keys(lines);
  useEffect(() => {
    const node = stream.current;
    if (node && follow.current) node.scrollTop = node.scrollHeight;
  }, [lines.length, round]);

  const find = (name: string) => meeting.guests.find((g) => g.name === name);
  const gone = (name: string) => {
    const person = find(name);
    return !person || withdrew(person);
  };
  const links = introductions(meeting.guests.map((g) => g.name))
    .filter((link) => link.to === guest.name || link.from === guest.name)
    .sort((a, b) => Number(b.to === guest.name) - Number(a.to === guest.name));
  const complete = alex ? onboardedAt(entries) : undefined;

  function row(line: Line, key: string, expanded: boolean) {
    if (line.kind === 'section')
      return (
        <h3 className={panel.section} key={key}>
          {line.title}
        </h3>
      );
    if (line.kind === 'step' || line.kind === 'receipt')
      return (
        <div className={panel.step} key={key} data-quiet={line.kind === 'receipt' || !!line.quiet}>
          <p>
            <b>{line.text}</b>
            {technical && line.tool && <code>{line.tool}</code>}
            {line.kind === 'step' && (!line.hidden || showSources) && line.detail && (
              <span>{line.detail}</span>
            )}
          </p>
          <time dateTime={line.at}>{clock(line.at)}</time>
        </div>
      );
    if (line.kind === 'milestone')
      return (
        <div className={panel.milestone} key={key}>
          <Check />
          <p>
            <b>{line.text}</b>
            <span>{line.detail}</span>
          </p>
          <time dateTime={line.at}>{clock(line.at)}</time>
        </div>
      );
    if (line.kind === 'waiting')
      return (
        <p className={panel.waiting} key={key}>
          <i aria-hidden="true" />
          {line.text}
        </p>
      );
    if (line.kind === 'outcome')
      return (
        <p className={panel.outcome} key={key} data-gone={line.gone}>
          {line.gone ? <Cross /> : <Check />}
          {line.text}
        </p>
      );
    if (line.kind === 'match') {
      if (alex && !links.length) return null;
      return (
        <div className={panel.match} key={key}>
          {!alex && (
            <section>
              <h4>
                {guest.name}’s profile {showSources && <small>Simulated</small>}
              </h4>
              <p>{guest.interest}</p>
              {guest.offer && <p>Can share: {guest.offer}</p>}
            </section>
          )}
          {links.length > 0 && (
            <section>
              <h4>
                Why {guest.name} was matched {showSources && <small>Derived from profiles</small>}
              </h4>
              <ul>
                {links.map((link) => {
                  const lost = gone(link.from) || gone(link.to);
                  return (
                    <li key={link.from + link.to} data-lost={lost}>
                      <span className={panel.duo}>
                        <Avatar guest={find(link.from)!} />
                        <Towards lost={lost} />
                        <Avatar guest={find(link.to)!} />
                      </span>
                      <span>
                        {link.reason}
                        {lost && <em> No longer at the table.</em>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      );
    }
    const e = line.entry;
    return (
      <article
        className={panel.row}
        key={key}
        data-side={e.inbound ? 'agent' : 'dege'}
        data-decision={line.decision}
      >
        <div className={panel.meta}>
          <b>
            {!e.inbound ? (
              <Image src="/dege/mark.svg" width={18} height={16} alt="" />
            ) : alex ? (
              <i>I</i>
            ) : (
              <span className={panel.mini}>
                <Avatar guest={guest} />
              </span>
            )}
            {e.inbound ? agent : 'DEGE'}
          </b>
          <time dateTime={e.at}>{clock(e.at)}</time>
        </div>
        <div className={panel.bubble}>
          <p className={panel.lead}>
            {line.decision === 'yes' && <Check />}
            {line.decision === 'no' && <Cross />}
            {line.lead}
          </p>
          {line.fields && (
            <dl>
              {line.fields.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {line.body &&
            !(dismiss && line.decision === 'yes' && line.body === guest.name + ' is in.') && (
              <p>{line.body}</p>
            )}
          {dismiss && technical && !line.scripted && e.origin === 'simulated' && (
            <small>Simulated</small>
          )}
          {line.going && (
            <p className={panel.going}>
              <span className={panel.faces}>
                {line.going.map((name) => {
                  const person = find(name);
                  return person ? <Avatar key={name} guest={person} /> : null;
                })}
              </span>
              {line.going.join(', ')}
            </p>
          )}
          {line.facts && (
            <details open={expanded}>
              <summary>
                <svg viewBox="0 0 8 10" width="8" height="10" aria-hidden="true">
                  <path d="M1.5 1 6 5 1.5 9" />
                </svg>
                Invitation details
              </summary>
              <dl>
                {line.facts.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
          {showSources && line.scripted && <small>Scripted reply</small>}
          {technical && e.tool && <code>{e.tool}</code>}
        </div>
      </article>
    );
  }

  const conversation = (expanded: boolean) => (
    <>
      <div className={panel.heading}>
        <div className={panel.title}>
          <h2>
            <Avatar guest={guest} />
            {agent}
            <svg viewBox="0 0 22 12" width="22" height="12" role="img" aria-label="and">
              <path d="M4 3.5H20M18 8.5H2" />
              <path d="M17 1 20 3.5 17 6M5 6 2 8.5 5 11" />
            </svg>
            DEGE
          </h2>
          {expanded ? (
            <button type="button" onClick={() => dialog.current?.close()}>
              Close
              <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
                <path d="M2 2 10 10M10 2 2 10" />
              </svg>
            </button>
          ) : (
            <button type="button" aria-label="Open conversation" onClick={() => read(true)}>
              Open
              <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
                <path d="M3 9 9.5 2.5M4.5 2.5h5v5" />
              </svg>
            </button>
          )}
        </div>
        {!dismiss && (
          <p className={panel.origin}>
            {archived
              ? 'Archived summary. Message text was not kept.'
              : alex
                ? 'MCP activity and simulated invitations. WhatsApp stays private.'
                : 'Simulated guest and agent. ' + guest.name + ' is not a real person.'}
          </p>
        )}
        {alex &&
          (complete ? (
            <p className={panel.status} data-done="true">
              <Check />
              Onboarding complete
              <time dateTime={complete}>{clock(complete)}</time>
            </p>
          ) : (
            !archived && (
              <p className={panel.status} data-done="false">
                <i aria-hidden="true" />
                Onboarding in progress
              </p>
            )
          ))}
      </div>
      <div
        ref={expanded && !dismiss ? undefined : stream}
        onScroll={(e) => {
          if (expanded && !dismiss) return;
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 35;
        }}
        className={panel.stream}
        role="log"
        aria-label="Recorded exchanges"
      >
        {dismiss && technical && (
          <p className={panel.origin}>
            {archived
              ? 'Archived summary. Message text was not kept.'
              : alex
                ? 'Instinct uses MCP. WhatsApp entries contain timestamps only.'
                : guest.name + ' and their agent are simulated.'}
          </p>
        )}
        {lines.map((line, i) => row(line, ids[i]!, expanded))}
      </div>
      <footer>
        <span>Madrid time</span>
        {(dismiss || (alex && entries.some((e) => e.technical || e.tool))) && (
          <button
            type="button"
            aria-expanded={dismiss ? technical : undefined}
            aria-pressed={dismiss ? undefined : technical}
            onClick={() => {
              toggle(!technical);
            }}
          >
            {dismiss
              ? technical
                ? 'Hide details'
                : 'Details'
              : technical
                ? 'Hide MCP details'
                : 'Show MCP details'}
          </button>
        )}
      </footer>
    </>
  );
  return (
    <section className={panel.panel} data-modal={!!dismiss} aria-label="Agent exchange">
      {!dismiss && conversation(false)}
      <dialog
        onClose={() => (dismiss ? dismiss() : read(false))}
        ref={dialog}
        className={panel.reader}
        aria-label={agent + ' and DEGE'}
      >
        {reading && conversation(true)}
      </dialog>
    </section>
  );
}
