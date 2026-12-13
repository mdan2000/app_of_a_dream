import { useEffect, useState } from 'react';
import type { Meeting } from './proposals';
import type { Step } from './journey';
import s from './updates.module.css';

export type Target = { step: string; guest?: string; tab?: string };

type Update = Target & { note: string; action: string; ended?: boolean };

function invitation(step: Step, meeting: Meeting) {
  const names = new Intl.ListFormat('en-GB');
  const answers = (tone: 'yes' | 'no') =>
    step.facts.flatMap((f) => (f.tone === tone && f.who ? [f.who] : []));
  const left = answers('no');
  const pending = meeting.guests.filter((g) => g.status === 'Pending');
  const guest = pending.length === 1 ? pending[0]?.name : undefined;
  const accepted = answers('yes');
  const waiting = guest === 'Alex' ? 'Instinct' : guest;
  const note = [
    left.length && names.format(left) + ' withdrew',
    accepted.length && names.format(accepted) + ' accepted',
    waiting ? 'Waiting for ' + waiting : pending.length && pending.length + ' replies pending',
  ]
    .filter(Boolean)
    .join('. ');
  return {
    note: pending.length ? note : step.note,
    action: guest ? 'View pending reply' : 'View invitation',
    step: step.id,
    guest: guest ?? left.at(-1),
  };
}

export function meetingUpdate(m: Meeting): Update {
  const steps = m.steps ?? [];
  const now = steps.find((step) => step.state === 'now');
  const result = steps.find((step) => step.id === 'outcome');
  if (result?.at || !now)
    return {
      note: result?.at ? result.note : m.status,
      action: 'View outcome',
      step: 'outcome',
      ended: true,
    };
  if (m.status === 'Paused')
    return { note: 'Organizer paused for review', action: 'View activity', step: now.id };
  const host = steps.findLast((step) => step.id.startsWith('host') && step.at);
  if (now.id.startsWith('invite-') && now.facts.length) return invitation(now, m);
  if (now.id === 'profile' || now.id === 'matching')
    return {
      note: now.id === 'matching' ? 'Alex’s profile received' : now.note,
      action: 'View conversation',
      step: 'profile',
      guest: 'Alex',
    };
  const mail = now.id.startsWith('host') ? now : host;
  if (mail && m.mail?.some((entry) => entry.phase === (mail.id === 'host' ? 'initial' : 'final')))
    return {
      note: mail.title + ' · ' + mail.note,
      action: 'View host thread',
      tab: 'Organizer email',
      step: mail.id,
    };
  const step = now.facts.length ? now : (steps.findLast((s) => s.at) ?? now);
  return { note: now.note, action: 'View activity', step: step.id };
}

export function MeetingUpdate({
  meeting,
  hidden,
  visit,
}: {
  meeting: Meeting;
  hidden: boolean;
  visit: (target: Target) => void;
}) {
  const update = meetingUpdate(meeting);
  const ended = !!update.ended;
  // Mounted per run. Only announce a finish that happened while we were watching.
  const [quiet, silence] = useState(ended);
  useEffect(() => {
    if (!ended || quiet) return;
    const timer = setTimeout(() => silence(true), 20000);
    return () => clearTimeout(timer);
  }, [ended, quiet]);
  if (hidden || quiet || !meeting.steps?.some((step) => step.facts.length)) return null;
  return (
    <div className={s.notice}>
      <span role="status">
        {update.step.startsWith('invite-') && update.step.replace('invite-', 'Invitation ') + ' · '}
        {update.note}
      </span>
      <button
        onClick={() => {
          if (ended) silence(true);
          visit(update);
        }}
      >
        {update.action}
      </button>
    </div>
  );
}
