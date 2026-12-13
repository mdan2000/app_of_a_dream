import { useState } from 'react';
import type { Step } from './journey';
import s from './progress.module.css';

export function Evidence({ steps, select }: { steps: Step[]; select: (name: string) => void }) {
  const [details, toggle] = useState(false);
  // The group opens the meeting, even if the host request has the same timestamp.
  const group = steps.find((step) => step.id === 'matching')?.facts.find((f) => f.kind === 'group');
  const facts = steps
    .filter((step) => step.id !== 'profile' && step.id !== 'matching')
    .flatMap((step) => step.facts)
    .sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  if (group) facts.push(group);
  return (
    <section className={s.evidence} aria-label="Meeting activity">
      <div className={s.heading}>
        <span>Madrid time</span>
        <button aria-expanded={details} onClick={() => toggle(!details)}>
          {details ? 'Hide details' : 'Details'}
        </button>
      </div>
      {facts.map((fact, i) => (
        <div key={i} data-tone={fact.tone}>
          <time dateTime={fact.at}>
            {fact.at &&
              new Date(fact.at).toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid' })}
          </time>
          <div>
            {fact.who ? (
              <button aria-haspopup="dialog" onClick={() => select(fact.who!)}>
                {fact.text}
              </button>
            ) : details ? (
              fact.text
            ) : (
              fact.text.replace(/ over MCP$/, '')
            )}
            {fact.detail &&
              (details ||
                (fact.source !== 'private' && fact.detail !== 'Answered by Instinct over MCP')) &&
              !(fact.tone === 'yes' && fact.detail === fact.who + ' is in.') && (
                <span>{fact.detail}</span>
              )}
          </div>
          {details && fact.source !== 'recorded' && (
            <small>{fact.scripted ? 'Scripted' : fact.source}</small>
          )}
        </div>
      ))}
      {!facts.length && <p>No events recorded yet.</p>}
    </section>
  );
}
