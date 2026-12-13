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
        {current && (
          <>
            <b>{current.state === 'stopped' ? 'Stopped' : current.title}</b>{' '}
            {current.state === 'stopped' && !current.facts.length ? 'Run ended' : current.note}
          </>
        )}
        {selected && <button onClick={() => inspect('')}>Show latest</button>}
      </div>
    </div>
  );
}

export function Evidence({ step, select }: { step: Step; select: (name: string) => void }) {
  return (
    <section className={s.evidence} aria-label="Step evidence">
      <div className={s.heading}>
        <b>{step.title}</b> <span>Madrid time</span>
      </div>
      {step.facts.map((fact, i) => (
        <div key={i} data-tone={fact.tone}>
          <time dateTime={fact.at}>
            {fact.at &&
              new Date(fact.at).toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid' })}
          </time>
          <div>
            {fact.who ? <button onClick={() => select(fact.who!)}>{fact.text}</button> : fact.text}
            {fact.detail && <span>{fact.detail}</span>}
          </div>
          {fact.source !== 'recorded' && <small>{fact.scripted ? 'Scripted' : fact.source}</small>}
        </div>
      ))}
      {!step.facts.length && <p>No events recorded yet.</p>}
    </section>
  );
}
