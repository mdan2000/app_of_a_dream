import type { CSSProperties } from 'react';
import type { Profile } from './graph';
import type { Meeting } from './proposals';
import s from './network.module.css';

type Line = { from: 'dege' | 'agent'; text: string; survey?: boolean };

/**
 * How this profile's onboarding would read, assembled only from the person's recorded Nova
 * survey answers. The questions are DEGE's; the answers are quoted as written. Nothing here was
 * sent or received, and the panel says so.
 */
export function script(person: Profile, meeting?: Meeting | null): Line[] {
  const answers = person.onboarding;
  if (!answers) return [];
  const lines: Line[] = [
    { from: 'agent', text: `Introducing ${person.name}: ${person.role}, ${person.city}.` },
  ];
  const ask = (question: string, answer: string) => {
    const text = answer?.trim();
    if (!text) return;
    lines.push({ from: 'dege', text: question }, { from: 'agent', text, survey: true });
  };
  ask('What are they working on right now?', answers.work);
  ask('Who are they hoping to meet?', answers.lookingFor);
  ask('What can they offer other people?', answers.offers);
  const ties = person.degree === 1 ? '1 connection' : person.degree + ' connections';
  const table = !meeting
    ? 'No table suggested yet.'
    : 'Suggested table: ' +
      meeting.title +
      (meeting.venue && meeting.venue !== 'Unassigned' ? ', ' + meeting.venue : '') +
      '.';
  lines.push({ from: 'dege', text: `Profile complete, with ${ties} in the network. ${table}` });
  return lines;
}

function day(iso: string) {
  const date = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function Onboarding({ person, meeting }: { person: Profile; meeting?: Meeting | null }) {
  const lines = script(person, meeting);
  const agent = person.name + '’s agent';
  const date = person.onboarding?.date;
  return (
    <div className={s.talk}>
      <p className={s.notice}>
        <b>Simulation</b>
        Replayed from {person.name}’s Nova survey response{date ? ' of ' + day(date) : ''}. No agent
        was connected and no messages were sent.
      </p>
      <ol className={s.chat} aria-label={'Simulated onboarding between ' + agent + ' and DEGE'}>
        {lines.map((line, i) => (
          <li key={i} data-from={line.from} style={{ '--i': i } as CSSProperties}>
            <b>{line.from === 'dege' ? 'DEGE' : agent}</b>
            <p lang={line.survey ? 'es' : undefined}>{line.text}</p>
            {line.survey && <small>Survey answer, as written</small>}
          </li>
        ))}
      </ol>
    </div>
  );
}
