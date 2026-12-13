import type { State } from '@/components/demo/control-room';
import { introduction } from '../meetings/introductions';
import { activeMeeting } from '../meetings/feed';
import type { Meeting } from '../meetings/proposals';

type Event = State['events'][number];
type Turn = { at: string; actor: string; text: string; secondary?: boolean };
type Row = [string, string];
export type Step = {
  label: string;
  caption: string;
  title: string;
  reason: string;
  rows: Row[];
  turns: Turn[];
  channel?: string;
};
export type Story = { source: 'Live' | 'Archive' | 'Sample'; steps: Step[] };

const list = (names: string[]) => new Intl.ListFormat('en').format(names);
const safe = (text?: string | null) =>
  text &&
  !/@|https?:|[a-z0-9]{24}/i.test(text) &&
  !/\b(token|secret|password|key|linkCode)\b/i.test(text)
    ? text
    : '';
const turn = (at: string, actor: string, text: string) => ({ at, actor, text });
const agentName = (e: Event) => e.actor.replace(/^agent:/, '');

function hostStep(events: Event[], provider: boolean, final: boolean, venue: string): Step {
  const turns: Turn[] = [];
  const phase = final ? 'final' : 'initial';
  const reply = provider ? 'provider_' + phase : 'venue';
  const sent = provider ? 'provider_sent_' + phase : 'venue';
  const answered = events.some((e) => e.kind === reply && e.actor === 'venue');
  const requested = events.some((e) => e.kind === sent && e.actor === 'dege');
  const held = !final && events.some((e) => e.kind === 'booked');
  for (const e of events) {
    const incoming = e.actor === 'venue';
    if (e.kind !== (incoming ? reply : sent)) continue;
    turns.push(
      turn(
        e.at,
        incoming ? (provider ? 'Test host' : 'Host') : 'DEGE',
        safe(e.body) ||
          (incoming
            ? 'Reply recorded. Excerpt unavailable.'
            : 'Request recorded. Excerpt unavailable.'),
      ),
    );
  }
  const task = final ? 'the final headcount' : 'a room for the group';
  return {
    label: final ? 'Headcount' : 'Host',
    caption: safe(venue) && venue !== 'Pending' ? venue : 'Host',
    channel: provider
      ? turns.length
        ? 'Email · Test host'
        : 'Draft · No send recorded'
      : 'Simulated exchange',
    title: held
      ? 'Room held'
      : answered
        ? 'The host replied'
        : requested
          ? 'Waiting for the host'
          : 'Request drafted',
    reason: held
      ? 'DEGE recorded a simulated booking. Each guest still has to decide.'
      : answered
        ? 'DEGE received a reply about ' + task + '.'
        : requested
          ? 'DEGE asked the host about ' + task + '. No reply recorded yet.'
          : 'DEGE prepared a request for ' + task + '. There is no sent email on record.',
    rows: [],
    turns,
  };
}

function invitation(
  names: string[],
  person: string,
  version: number,
  removed: string[],
  events: Event[],
  archived = false,
): Step {
  const votes = events.filter(
    (e) => ['yes', 'no'].includes(e.kind) && names.includes(agentName(e)),
  );
  const yes = votes.filter((e) => e.kind === 'yes').map(agentName);
  const no = votes.filter((e) => e.kind === 'no').map(agentName);
  const pending = names.filter((n) => !yes.includes(n) && !no.includes(n));
  const checked = events.findLast((e) => e.kind === 'check' && agentName(e) === person);
  const mail = events.find((e) => e.kind === 'email');
  const delivery = events.findLast((e) => e.kind === 'updates' && e.title.endsWith('→ invited'));
  // Highlight the acceptance affected by a lost introduction, without predicting a later vote.
  const linked = yes.filter((n) => introduction(n, no));
  const primary = linked.length ? linked : yes.slice(0, 1);
  const polled = !!(checked || delivery);
  const original = version === 1;
  const waiting = pending.includes(person);
  const versionName = original ? 'the original invitation' : 'invitation ' + version;
  const turns: Turn[] = [];
  for (const e of events) {
    if (e === mail)
      turns.push(
        turn(
          e.at,
          'DEGE',
          original
            ? 'Issued the original invitation for ' + names.length + '.'
            : 'Asked the remaining ' + names.length + ' to decide again.',
        ),
      );
    if (e === checked) turns.push(turn(e.at, 'Instinct', 'Checked for an update.'));
    if (e === delivery) turns.push(turn(e.at, 'DEGE', 'Returned ' + versionName + ' to Instinct.'));
    if (votes.includes(e)) {
      const name = agentName(e);
      const detail =
        name === person
          ? ''
          : safe(e.body)
              ?.replace(/\s*\(scripted\)$/, '')
              .slice(0, 240);
      turns.push({
        secondary: e.kind === 'yes' && name !== person && !primary.includes(name),
        ...turn(
          e.at,
          name === person ? 'Instinct' : name + '’s agent',
          (e.kind === 'yes' ? 'Accepted' : 'Declined') + (detail ? ' · ' + detail : '.'),
        ),
      });
    }
  }
  const change = removed.length
    ? list(removed) + ' declined. Earlier acceptances don’t carry over. '
    : '';
  const decision = no.length
    ? list(no) +
      ' declined ' +
      versionName +
      '. ' +
      (yes.length ? list(primary) + ' accepted that same version. ' : '') +
      (pending.length ? 'No revised invitation sent yet.' : '')
    : change;
  const rows: Row[] = [];
  if (pending.length)
    rows.push(['Pending', pending.map((n) => (n === person ? n + ' via Instinct' : n)).join(', ')]);
  if (yes.length) rows.push(['Accepted', yes.join(', ')]);
  if (no.length) rows.push(['Declined', no.join(', ')]);
  const drafting = !mail && !votes.length && !archived;
  return {
    label: names.length + ' guests',
    caption: original ? 'Original invitation' : 'Invitation ' + version + ' · Revised',
    title: drafting
      ? 'Group revised'
      : waiting && (polled || pending.length === 1)
        ? 'Waiting for Instinct'
        : pending.length
          ? 'Waiting for replies'
          : no.length
            ? 'Group changed'
            : 'Everyone accepted',
    reason:
      decision +
      (drafting
        ? 'No invitation sent yet.'
        : waiting && polled
          ? ' Instinct checked for updates without answering.'
          : !decision
            ? pending.length
              ? 'Each agent decides for the group named on this invitation.'
              : 'All ' + names.length + ' guests accepted ' + versionName + '.'
            : ''),
    rows,
    turns,
    channel: 'Agent summary · Simulated guests',
  };
}

function outcome(names: string[], at: string): Step {
  return {
    label: 'Outcome',
    caption: 'Final group',
    title: names.length + ' confirmed',
    reason: 'Everyone on the final invitation agreed to meet.',
    rows: [['Attending', names.join(', ')]],
    turns: [turn(at, 'DEGE', 'Confirmed the group of ' + names.length + '.')],
  };
}

export function liveStory(state: State): Story | null {
  const m = activeMeeting(state);
  if (!m) return null;
  const { events } = state;
  const profile = events.find((e) => e.kind === 'profile' && e.actor.startsWith('agent:'));
  const intro = events.find((e) => e.kind === 'mcp');
  const agent = profile ?? intro;
  const person = safe(agent ? agentName(agent) : m.guests[0]?.name);
  const group = events.find(
    (e) => e.kind === 'group' && e.title.split(': ')[1]?.split(', ').includes(person),
  );
  const names =
    group?.title
      .split(': ')[1]
      ?.split(', ')
      .filter((n) => safe(n)) ?? [];
  const matching = events.find((e) => e.kind === 'matching');
  const firstCheck = events.find((e) => e.kind === 'check');
  const firstWait = events.find((e) => e.kind === 'updates' && e.title.endsWith('→ waiting'));
  const steps: Step[] = [];
  const rows: Row[] = [];
  const turns: Turn[] = [];
  for (const e of events) {
    if (e.kind === 'mcp' && e.actor === 'agent:' + person) {
      const text = e.title.endsWith('answer_questions')
        ? 'Answered profile questions.'
        : 'Connected to DEGE.';
      if (turns.at(-1)?.text !== text) turns.push(turn(e.at, 'Instinct', text));
    }
    if (e.kind === 'profile' && e.actor === 'dege')
      turns.push(turn(e.at, 'DEGE', 'Estimated missing profile details.'));
    if (e === profile) {
      turns.push(turn(e.at, 'Instinct', 'Shared the networking profile.'));
      for (const field of ['Interests', 'Free', 'City']) {
        const value = safe(
          e.body
            ?.split('\n')
            .find((line) => line.startsWith(field + ': '))
            ?.slice(field.length + 2),
        );
        if (value && value !== '-') rows.push([field, value.slice(0, 160)]);
      }
    }
    if (e === matching) {
      const pool = e.title.match(/grouping (\d+ people)/)?.[1];
      turns.push(turn(e.at, 'DEGE', 'Started matching' + (pool ? ' across ' + pool : '') + '.'));
    }
    if (firstWait && (!group || firstWait.at < group.at)) {
      if (e === firstCheck && firstCheck.at <= firstWait.at)
        turns.push(turn(e.at, 'Instinct', 'Checked for an update.'));
      if (e === firstWait) turns.push(turn(e.at, 'DEGE', 'Still waiting for a group or venue.'));
    }
  }
  if (turns.length || !group)
    steps.push({
      label: 'Onboarding',
      caption: 'Personal agent',
      title: profile ? 'Profile received' : intro ? 'Instinct connected' : 'Waiting for Instinct',
      reason: profile
        ? 'DEGE has ' + person + '’s networking profile.'
        : 'DEGE needs a networking profile before it can look for a group.',
      rows,
      turns,
    });
  if (group)
    steps.push({
      label: 'Group',
      caption: 'Matching',
      title: names.length + ' people matched',
      reason: 'DEGE proposed a group. Nobody has been asked to commit yet.',
      rows: [['Matched', names.join(', ')]],
      turns: [
        turn(group.at, 'DEGE', safe(group.body) || 'Formed a group of ' + names.length + '.'),
      ],
    });
  const start = events.findIndex((e) => ['email', 'yes', 'no', 'update'].includes(e.kind));
  const initial = events.slice(0, start < 0 ? undefined : start);
  if (initial.some((e) => e.kind === 'venue' || e.kind === 'booked' || e.kind.endsWith('_initial')))
    steps.push(hostStep(initial, !!m.provider, false, m.venue));
  const end = events.findIndex(
    (e, i) =>
      i > start &&
      (e.kind === 'confirmed' ||
        e.kind.endsWith('_final') ||
        (e.kind === 'venue' && e.actor === 'dege' && e.title.includes('final headcount'))),
  );
  let roster = names;
  if (start >= 0 && names.length) {
    const rounds: Event[][] = [[]];
    for (const e of events.slice(start, end < 0 ? undefined : end)) {
      if (e.kind === 'update') rounds.push([]);
      rounds.at(-1)!.push(e);
    }
    let removed: string[] = [];
    for (const [i, round] of rounds.entries()) {
      roster = roster.filter((n) => !removed.includes(n));
      steps.push(invitation(roster, person, i + 1, removed, round));
      removed = round.filter((e) => e.kind === 'no').map(agentName);
    }
  }
  const confirmed = events.find((e) => e.kind === 'confirmed');
  if (end >= 0 && events.slice(end).some((e) => e.kind === 'venue' || e.kind.endsWith('_final')))
    steps.push(hostStep(events.slice(end), !!m.provider, true, m.venue));
  if (confirmed)
    steps.push(
      outcome(
        confirmed.title
          .split(': ')[1]
          ?.split(', ')
          .filter((n) => safe(n)) ?? roster,
        confirmed.at,
      ),
    );
  else if (m.status === 'Stopped' || m.status === 'Closed')
    steps.push({
      label: 'Outcome',
      caption: 'End of run',
      title: 'Meeting ' + m.status.toLowerCase(),
      reason: 'No final group was confirmed.',
      rows: [],
      turns: [],
    });
  if (steps.some((step) => step.turns.some((t) => !Number.isFinite(Date.parse(t.at))))) return null;
  return { source: 'Live', steps };
}

// History retains timestamps and decisions, never the contents of email or profile text.
export function archivedStory(m: Meeting): Story | null {
  const personal = Object.entries(m.threads ?? {}).find(([, entries]) =>
    entries.some((e) => e.text === 'Table confirmed'),
  );
  if (!personal || !m.decisions?.length) return null;
  const [person, entries] = personal;
  const confirmed = entries.find((e) => e.text === 'Table confirmed')!;
  const profile = entries.find((e) => e.text === 'Networking profile received');
  const group = entries.find((e) => e.text === 'Group formed');
  const steps: Step[] = [];
  if (profile)
    steps.push({
      label: 'Onboarding',
      caption: 'Personal agent',
      title: 'Profile received',
      reason: 'The archive keeps the time of this exchange, without profile details.',
      rows: [],
      turns: [turn(profile.at, 'Instinct', 'Shared the networking profile.')],
    });
  let roster = m.guests.map((g) => g.name);
  if (group)
    steps.push({
      label: 'Group',
      caption: 'Matching',
      title: roster.length + ' people matched',
      reason: 'DEGE proposed a group for the first invitation.',
      rows: [['Matched', roster.join(', ')]],
      turns: [turn(group.at, 'DEGE', 'Formed the group.')],
    });
  function archiveHost(final: boolean) {
    const mail = m.mail?.filter((e) => 'phase' in e && e.phase === (final ? 'final' : 'initial'));
    if (!mail?.length) return;
    steps.push({
      label: final ? 'Headcount' : 'Host',
      caption: m.venue,
      channel: m.provider ? 'Email · Test host' : 'Simulated exchange',
      title: mail.some((e) => e.fromHost) ? 'The host replied' : 'Request recorded',
      reason: 'The archive keeps delivery times without the message text.',
      rows: [],
      turns: mail.map((e) =>
        turn(
          e.at,
          e.fromHost ? (m.provider ? 'Test host' : 'Host') : 'DEGE',
          e.fromHost ? 'Reply recorded.' : 'Request recorded.',
        ),
      ),
    });
  }
  archiveHost(false);
  let removed: string[] = [];
  for (const [i, answers] of m.decisions.entries()) {
    roster = roster.filter((n) => !removed.includes(n));
    const votes: Event[] = [];
    for (const name of roster) {
      const entry = m.threads?.[name]?.find((e) => e.version === i + 1 && e.text === answers[name]);
      if (!entry || !Number.isFinite(Date.parse(entry.at))) return null;
      votes.push({
        eventId: '',
        at: entry.at,
        actor: 'agent:' + name,
        kind: entry.text === 'Accepted' ? 'yes' : 'no',
        body: null,
        title: '',
      });
    }
    steps.push(
      invitation(
        roster,
        person,
        i + 1,
        removed,
        votes.sort((a, b) => a.at.localeCompare(b.at)),
        true,
      ),
    );
    removed = roster.filter((n) => answers[n] === 'Declined');
  }
  if (removed.length || !roster.length || !Number.isFinite(Date.parse(confirmed.at))) return null;
  archiveHost(true);
  steps.push(outcome(roster, confirmed.at));
  if (steps.some((step) => step.turns.some((t) => !Number.isFinite(Date.parse(t.at))))) return null;
  return { source: 'Archive', steps };
}

// Illustrative milestones only. No copied chat, provider messages or run data.
export function sample(): Story {
  const events: Event[] = [];
  function add(kind: string, actor = 'dege', title = '') {
    const at = new Date(Date.UTC(2026, 0, 1, 16, events.length)).toISOString();
    events.push({ eventId: String(events.length), kind, actor, title, at, body: null });
  }
  add('mcp', 'agent:Alex');
  add('profile', 'agent:Alex');
  add('check', 'agent:Alex');
  add('updates', 'dege', '→ waiting');
  add('matching');
  let names = ['Alex', 'Sofía', 'Marta', 'Laura', 'Diego', 'James'];
  add('group', 'dege', 'Group formed: ' + names.join(', '));
  add('venue');
  add('venue', 'venue');
  add('booked');
  for (const left of ['Sofía', 'Marta', '']) {
    if (names.length < 6) add('update');
    add('email');
    for (const n of names) add(n === left ? 'no' : 'yes', 'agent:' + n);
    names = names.filter((n) => n !== left);
  }
  add('confirmed', 'dege', 'Everyone left is in: ' + names.join(', '));
  const story = liveStory({ run: { step: 'done', runId: 'sample', round: 2 }, events })!;
  return { source: 'Sample', steps: story.steps };
}
