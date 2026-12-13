import { proposalSubject } from './instinct-draft';
import { FOUNDER_TABLE, tableIntroductions } from './people';
import { shakers, tableName } from './shakers';
import type { Run, TimelineEvent } from './store';
import type { MeetingDetails } from './emails';

// Created alongside the actual invitation, never from the signup profile or operator text.
export function coffeeProposal(
  meeting: MeetingDetails & { slot: string; startsAt: Date },
  going: string[],
) {
  const local = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(meeting.startsAt);
  const weekday = local.find((p) => p.type === 'weekday')?.value;
  const hour = Number(local.find((p) => p.type === 'hour')?.value);
  if (
    meeting.venueName !== shakers.name ||
    meeting.address !== shakers.address ||
    meeting.pricePerPerson !== 0 ||
    meeting.slot !== 'weekday_evening' ||
    !weekday ||
    ['Sat', 'Sun'].includes(weekday) ||
    !(hour >= 18 && hour < 22) ||
    going.length < 3 ||
    going.length > 6 ||
    new Set(going).size !== going.length ||
    !going.includes('Alex') ||
    !going.every((name) => name === 'Alex' || FOUNDER_TABLE.some((p) => p.name === name))
  )
    return;
  return [
    'DEGE · Simulated proposal for Alex · ' + tableName,
    'Coffee and seed fundraising · Initial host approval only',
    'When: ' + meeting.when + ' (Europe/Madrid, 2 hours)',
    'Where: ' + meeting.venueName + ', ' + meeting.address,
    'Price: free (0 EUR)',
    'Proposed group: ' + going.join(', ') + ' (' + going.length + ' people)',
    ...tableIntroductions(going),
  ].join('\n');
}

export function needsDelivery(run: Run) {
  return !!(run.data.consentV1 && run.data.providerEmail && !run.data.directMcp);
}

export function pendingProposal(run: Run | null, id: string | undefined, events: TimelineEvent[]) {
  const d = run?.data;
  const mail = d?.personEmail;
  if (
    !run ||
    run.runId !== id ||
    !d?.consentV1 ||
    !d.office ||
    d.directMcp ||
    run.step !== 'deciding' ||
    d.round !== 0 ||
    !d.personId ||
    d.answers['0']?.[d.personId] ||
    !mail?.proposal ||
    mail.final ||
    mail.round !== 0 ||
    !d.roundSentAt ||
    events.some((e) => e.kind === 'signal') ||
    (d.providerEmail &&
      !events.some(
        (e) =>
          e.actor === 'venue' &&
          e.kind === 'provider_initial' &&
          Date.parse(e.at) <= d.roundSentAt!,
      ))
  )
    throw Error(
      'Expected the current unanswered initial invitation after host approval, before delivery.',
    );
  return { subject: proposalSubject(id), body: mail.proposal, issued: d.roundSentAt };
}
