import { useState } from 'react';
import type { Step } from './journey';
import s from './progress.module.css';

export function Progress({
  steps,
  selected,
  inspect,
}: {
  steps: Step[];
  selected: string;
  inspect: (id: string) => void;
}) {
  const current =
    steps.find((step) => step.state === 'now') ??
    steps.findLast((step) => step.state === 'stopped' || step.state === 'done');
  const summary = steps.find((step) => step.id === selected) ?? current;
  return (
    <div className={s.progress}>
      <nav aria-label="Meeting progress">
        {steps.map((step) => (
          <button
            key={step.id}
            data-state={step.state}
            aria-current={current === step ? 'step' : undefined}
            aria-pressed={selected === step.id}
            disabled={step.state === 'next' && !step.facts.length}
            onClick={() => inspect(selected === step.id ? '' : step.id)}
          >
            {step.label}
          </button>
        ))}
      </nav>
      <div role="status">
        {summary && (
          <span>
            <b>{summary.state === 'stopped' ? 'Stopped' : summary.title}</b>{' '}
            {summary.state === 'stopped' && !summary.facts.length ? 'Run ended' : summary.note}
          </span>
        )}
        {selected && <button onClick={() => inspect('')}>Show latest</button>}
      </div>
    </div>
  );
}

export function Evidence({
  step,
  select,
  pinned = false,
}: {
  step: Step;
  select: (name: string) => void;
  pinned?: boolean;
}) {
  const [details, toggle] = useState(false);
  return (
    <section className={s.evidence} aria-label="Step evidence">
      <div className={s.heading}>
        <span>Madrid time</span>
        {!pinned && <b>{step.title}</b>}
        <button aria-expanded={details} onClick={() => toggle(!details)}>
          {details ? 'Hide details' : 'Details'}
        </button>
      </div>
      {step.facts.map((fact, i) => (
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
      {!step.facts.length && <p>No events recorded yet.</p>}
    </section>
  );
}
