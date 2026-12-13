import { leaks } from './exchange';

type Event = {
  at: string;
  actor: string;
  kind: string;
  title?: string | null;
  body?: string | null;
};

/** How a fact is known. `derived` is DEGE's console reading the record, never a message. */
export type Source = 'recorded' | 'simulated' | 'derived' | 'private';
export type Fact = {
  kind?: 'group';
  at?: string;
  text: string;
  detail?: string;
  source: Source;
  who?: string;
  tone?: 'yes' | 'no' | 'wait';
  scripted?: boolean;
};
export type Step = {
  id: string;
  label: string;
  title: string;
  state: 'done' | 'now' | 'next' | 'stopped';
  /** When the step completed. Open steps have none. */
  at?: string;
  note: string;
  facts: Fact[];
};
export type Mail = {
  at: string;
  fromHost: boolean;
  /** Recorded excerpt or delivery notice. Archived and filtered text stays null. */
  text: string | null;
  phase: 'initial' | 'final';
  guests: number;
  subject?: string;
  confirmed?: boolean;
  pending?: 'processing' | 'clarification';
};

const PRIVATE = 'Private chat · timestamp only';
type Options = {
  names: string[];
  provider?: boolean;
  archive?: boolean;
  /** The run's own step, to tell a stopped run from one still moving. */
  step?: string;
};

/**
 * The host thread: the first request and its answer, then the headcount update and its answer.
 * With a test host the provider records are the thread; otherwise it is the simulated venue.
 */
export function correspondence(events: Event[], o: Options): Mail[] {
  const provider = o.provider ?? events.some((e) => e.kind.startsWith('provider_'));
  const attending = new Set(o.names);
  const mail: Mail[] = [];
  let requests = 0;
  for (const e of events) {
    if (e.kind === 'no' && e.actor.startsWith('agent:')) attending.delete(e.actor.slice(6));
    const text = !o.archive && e.body && !leaks(e.body) ? e.body : null;
    const previous = mail.at(-1);
    if (provider && e.kind === 'host_message' && previous) {
      mail.push({
        at: e.at,
        fromHost: true,
        text,
        phase: previous.phase,
        guests: previous.guests,
        pending: 'processing',
      });
      continue;
    }
    if (e.kind === 'wait' && previous?.pending) previous.pending = 'clarification';
    const stage = e.kind.match(/^provider_(sent_)?(initial|final)$/);
    if (provider && stage && e.actor === (stage[1] ? 'dege' : 'venue')) {
      const phase = stage[2] as Mail['phase'];
      const count = !stage[1] && e.title?.match(/^Host confirmed (\d+) guests?$/)?.[1];
      // The worker records the raw reply before deciding whether it confirms the request.
      if (!stage[1] && previous?.phase === phase && previous.pending === 'processing') {
        delete previous.pending;
        previous.confirmed = true;
        if (count) previous.guests = Number(count);
        continue;
      }
      mail.push({
        at: e.at,
        fromHost: !stage[1],
        confirmed: !stage[1],
        subject: stage[1] && !o.archive && e.title && !leaks(e.title) ? e.title : undefined,
        text:
          !o.archive && !e.body
            ? stage[1]
              ? 'Email sent. Message text unavailable.'
              : 'Reply received. Message text unavailable.'
            : text,
        phase,
        guests: count ? Number(count) : phase === 'initial' ? o.names.length : attending.size,
      });
    } else if (!provider && e.kind === 'venue') {
      const fromHost = e.actor === 'venue';
      if (!fromHost) requests++;
      if (!requests) continue;
      mail.push({
        at: e.at,
        fromHost,
        text,
        phase: requests > 1 ? 'final' : 'initial',
        guests: requests > 1 ? attending.size : o.names.length,
      });
    }
  }
  return mail;
}

/**
 * The run as milestones, in the order they happen: profile, matching, the first host request,
 * one step per invitation as guests withdraw, the host's answer to the final headcount, and the
 * outcome. Every time is an event's own timestamp. Group agreement, host confirmation and the
 * WhatsApp message stay separate facts.
 */
export function journey(events: Event[], o: Options): Step[] {
  const live = !o.archive;
  const provider = o.provider ?? events.some((e) => e.kind.startsWith('provider_'));
  type Round = {
    guests: number;
    facts: Fact[];
    answers: Map<string, string>;
    left: string[];
    last?: string;
  };
  const profile: Fact[] = [],
    matching: Fact[] = [],
    first: Fact[] = [],
    last: Fact[] = [],
    outcome: Fact[] = [];
  const rounds: Round[] = [];
  const attending = new Set(o.names);
  const seen = new Set<string>();
  // Out-of-band stamps (WhatsApp, the email signal) land in the step that was open.
  let phase = profile;
  let profileAt: string | undefined,
    groupAt: string | undefined,
    hostAt: string | undefined,
    finalAt: string | undefined,
    agreedAt: string | undefined,
    confirmedAt: string | undefined,
    closedAt: string | undefined;
  let requests = 0,
    mailedFirst = false,
    mailedLast = false;
  const once = (key: string, list: Fact[], fact: Fact) => {
    if (seen.has(key)) return;
    seen.add(key);
    list.push(fact);
  };
  const round = (): Round => {
    const next = { guests: attending.size, facts: [], answers: new Map(), left: [] };
    rounds.push(next);
    return next;
  };
  for (const e of events) {
    const { at, actor, kind } = e;
    if (!provider && kind.startsWith('provider_')) continue;
    const title = live ? (e.title ?? '') : '';
    const body = live ? (e.body ?? '') : '';
    if (kind === 'whatsapp')
      once(kind, profile, {
        at,
        text: 'Request sent to Instinct on WhatsApp',
        detail: PRIVATE,
        source: 'private',
      });
    else if (kind === 'reply')
      once(kind, phase, {
        at,
        text: 'Instinct replied on WhatsApp',
        detail: PRIVATE,
        source: 'private',
      });
    else if (kind === 'after_confirmation')
      once(kind, outcome, {
        at,
        text: 'WhatsApp follow-up to Alex recorded',
        detail: PRIVATE,
        source: 'private',
      });
    else if (kind === 'signal')
      once(kind, phase, { at, text: 'Invitation signal delivered by email', source: 'recorded' });
    else if (kind === 'guide')
      once(kind, profile, { at, text: 'An agent read DEGE’s guide', source: 'recorded' });
    else if (kind === 'mcp' && actor === 'agent:Alex') {
      const tool = title.match(/MCP (introduce_person|answer_questions)$/)?.[1];
      once('mcp' + tool, profile, {
        at,
        text:
          tool === 'introduce_person'
            ? 'Instinct introduced Alex over MCP'
            : tool === 'answer_questions'
              ? 'Instinct answered DEGE’s profile questions'
              : 'Instinct connected over MCP',
        source: 'recorded',
      });
    } else if (kind === 'profile' && actor === 'agent:Alex') {
      profileAt ??= at;
      const field = (label: string) => body.match(new RegExp('^' + label + ': (.+)$', 'm'))?.[1];
      const summary = [field('City'), field('Interests')]
        .filter((value): value is string => !!value && value !== '-' && !leaks(value))
        .join(' · ');
      once(kind, profile, {
        at,
        text: 'Networking profile received',
        detail: summary.slice(0, 240) || undefined,
        source: 'recorded',
      });
      phase = matching;
    } else if (kind === 'profile' && actor === 'dege')
      once('estimate', profile, {
        at,
        text: 'DEGE estimated the missing profile fields',
        source: 'derived',
      });
    else if (kind === 'matching')
      once(kind, matching, {
        at,
        text: 'DEGE started matching',
        detail: title.match(/^DEGE is grouping (\d+ people in [^@:/]+)$/)?.[1],
        source: 'recorded',
      });
    else if (kind === 'group') {
      if (groupAt || (title && !title.split(': ')[1]?.split(', ').includes('Alex'))) continue;
      groupAt = at;
      matching.push({
        kind: 'group',
        at,
        text: 'Group formed',
        detail: o.names.join(', '),
        source: 'recorded',
      });
      phase = first;
    } else if (kind === 'venue' && actor === 'dege') {
      requests++;
      if (requests === 1)
        first.push({
          at,
          text: provider
            ? 'DEGE drafted the host request for ' + o.names.length
            : 'DEGE asked the host for ' + o.names.length,
          source: provider ? 'recorded' : 'simulated',
        });
      else {
        last.push({
          at,
          text: provider
            ? 'DEGE drafted the headcount update for ' + attending.size
            : 'DEGE sent the final headcount of ' + attending.size,
          source: provider ? 'recorded' : 'simulated',
        });
        phase = last;
      }
    } else if (kind === 'venue' && actor === 'venue') {
      // With a test host the driver's stand-in line is not the host's answer.
      if (provider || !requests) continue;
      if (requests > 1) {
        finalAt ??= at;
      } else {
        hostAt ??= at;
        first.push({ at, text: 'Host agreed', source: 'simulated' });
      }
    } else if (kind === 'review' || kind === 'wait') {
      phase.push({
        at,
        text: kind === 'review' ? 'Organizer paused for review' : 'Waiting for host clarification',
        source: 'recorded',
        tone: 'wait',
      });
    } else if (kind === 'provider_sent_initial') {
      mailedFirst = true;
      first.push({ at, text: 'Email sent to the test host', source: 'recorded' });
    } else if (kind === 'provider_initial') {
      hostAt ??= at;
      first.push({ at, text: 'Host replied by email', source: 'recorded' });
    } else if (kind === 'provider_sent_final') {
      mailedLast = true;
      last.push({ at, text: 'Headcount update emailed to the test host', source: 'recorded' });
    } else if (kind === 'provider_final') {
      finalAt ??= at;
    } else if (kind === 'booked')
      first.push({ at, text: 'Room held for the group', source: 'simulated' });
    else if (kind === 'invitation' && groupAt) {
      const current = rounds.at(-1) ?? round();
      phase = current.facts;
      once('sending' + rounds.length, phase, {
        at,
        text: 'Sending invitations to the group of ' + current.guests,
        source: 'simulated',
      });
    } else if (kind === 'email') {
      const source: Source = title.includes('(real inbox)') ? 'recorded' : 'simulated';
      if (confirmedAt)
        once('final-mail', outcome, {
          at,
          text: 'Final table sent to ' + attending.size + ' guests',
          source,
        });
      else if (groupAt) {
        const current = rounds.at(-1) ?? round();
        once('mail' + rounds.length, current.facts, {
          at,
          text:
            (rounds.length > 1 ? 'Revised invitation' : 'Invitation') +
            ' sent to ' +
            current.guests +
            ' guests',
          source,
        });
        phase = current.facts;
      }
    } else if (kind === 'update') {
      const left = rounds.at(-1)?.left ?? [];
      const next = round();
      next.facts.push({
        at,
        text: 'New approval needed from all ' + next.guests + ' guests',
        detail: left.length ? 'After ' + left.join(' and ') + ' withdrew' : undefined,
        source: 'recorded',
      });
      phase = next.facts;
    } else if ((kind === 'yes' || kind === 'no') && actor.startsWith('agent:')) {
      const name = actor.slice(6);
      if (!attending.has(name)) continue;
      const current = rounds.at(-1) ?? round();
      if (current.answers.has(name)) continue;
      const alex = name === 'Alex';
      const reason =
        alex || leaks(body) ? '' : body.replace(/\s*\(scripted\)\s*$/, '').slice(0, 350);
      current.answers.set(name, kind);
      current.last = at;
      current.facts.push({
        at,
        who: name,
        tone: kind,
        text: name + (kind === 'yes' ? ' accepted' : ' withdrew'),
        detail: alex
          ? title.includes('over MCP')
            ? 'Answered by Instinct over MCP'
            : undefined
          : reason || undefined,
        source: alex ? 'recorded' : 'simulated',
        scripted: /\(scripted\)\s*$/.test(body) || undefined,
      });
      if (kind === 'no') {
        attending.delete(name);
        current.left.push(name);
      } else if (current.answers.size === current.guests && !current.left.length) agreedAt = at;
    } else if (kind === 'updates' && actor === 'dege') {
      const status = title.match(/→ (\w+)$/)?.[1];
      const current = rounds.at(-1);
      if (status === 'invited' && current && !current.answers.has('Alex'))
        once('read' + rounds.length, current.facts, {
          at,
          text: 'Instinct retrieved the invitation · no decision implied',
          source: 'recorded',
        });
      if (status === 'confirmed' && confirmedAt)
        once('read-final', outcome, {
          at,
          text: 'Instinct read the final table over MCP',
          source: 'recorded',
        });
    } else if (kind === 'confirmed') {
      confirmedAt ??= at;
      once(kind, outcome, {
        at,
        text: 'DEGE confirmed the table',
        detail: [...attending].join(', '),
        source: 'recorded',
        tone: 'yes',
      });
      phase = outcome;
    } else if (kind === 'done' && !confirmedAt) {
      closedAt ??= at;
      once(kind, outcome, {
        at,
        text: 'Closed without a table',
        detail: title && !leaks(title) ? title.slice(0, 200) : undefined,
        source: 'recorded',
        tone: 'no',
      });
    }
  }
  if (agreedAt)
    outcome.push({
      at: agreedAt,
      text: 'Group agreed',
      detail: 'All ' + attending.size + ' remaining guests accepted',
      source: 'derived',
      tone: 'yes',
    });
  if (finalAt)
    outcome.push({
      at: finalAt,
      text: provider ? 'Host replied to the final headcount' : 'Host confirmed the final headcount',
      source: provider ? 'recorded' : 'simulated',
    });
  outcome.sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''));
  // A run that began on WhatsApp ends there too. Until that message is stamped, say so.
  if (confirmedAt && seen.has('whatsapp') && !seen.has('after_confirmation'))
    outcome.push({
      text: 'No WhatsApp message to Alex recorded',
      detail: 'Delivery is tracked apart from the confirmation.',
      source: 'private',
      tone: 'wait',
    });

  const size = groupAt ? o.names.length : 0;
  const awaiting = (list: Fact[], mailed: boolean, idle: string) =>
    list.at(-1)?.tone === 'wait'
      ? list.at(-1)!.text
      : !list.length
        ? idle
        : provider && !mailed
          ? 'Sending the email'
          : 'Waiting for the host';
  const names = new Intl.ListFormat('en-GB');
  const steps: Omit<Step, 'state'>[] = [
    {
      id: 'profile',
      label: 'Profile',
      title: 'Networking profile',
      at: profileAt,
      note: profileAt
        ? 'Profile complete'
        : profile.some((fact) => fact.source !== 'private')
          ? 'Waiting for the profile'
          : 'Waiting for Instinct',
      facts: profile,
    },
    {
      id: 'matching',
      label: 'Matching',
      title: 'Matching',
      at: groupAt,
      note: groupAt ? size + ' people matched' : 'Grouping people',
      facts: matching,
    },
    {
      id: 'host',
      label: 'Host request',
      title: 'Host request' + (size ? ' for ' + size : ''),
      at: hostAt,
      note: hostAt ? 'Host replied' : awaiting(first, mailedFirst, 'Preparing the request'),
      facts: first,
    },
    ...(rounds.length
      ? rounds.map((r, i) => {
          const closed = i < rounds.length - 1;
          const pending = [...attending].filter((name) => !r.answers.has(name));
          const wait =
            pending.length === 1
              ? 'Waiting for ' + pending[0]
              : r.answers.size + ' of ' + r.guests + ' answered';
          const accepted = [...r.answers]
            .filter(([, answer]) => answer === 'yes')
            .map(([name]) => name);
          const agreed = !closed && !r.left.length && r.answers.size === r.guests;
          return {
            id: 'invite-' + (i + 1),
            label: (i ? 'Revised' : 'Invitation') + ' · ' + r.guests,
            title:
              'Invitation ' +
              (i + 1) +
              (i ? ' · revised for ' + r.guests : ' · ' + r.guests + ' guests'),
            at: closed || agreed ? r.last : undefined,
            note: closed
              ? r.left.join(' and ') + ' withdrew'
              : agreed
                ? 'All ' + r.guests + ' accepted'
                : r.left.length
                  ? r.left.join(' and ') +
                    ' withdrew. ' +
                    (accepted.length ? names.format(accepted) + ' accepted. ' : '') +
                    (pending.length ? wait + '. ' : '') +
                    'Revised invitation not sent yet.'
                  : wait,
            facts: r.facts,
          };
        })
      : [
          {
            id: 'invite-1',
            label: 'Invitation',
            title: 'Invitation',
            note: 'Preparing the invitation',
            facts: [],
          },
        ]),
    {
      id: 'host-final',
      label: 'Host update',
      title: 'Host update' + (last.length ? ' for ' + attending.size : ''),
      at: finalAt,
      note: finalAt
        ? 'Host replied'
        : (agreedAt ? 'Group agreed · ' : '') + awaiting(last, mailedLast, 'Preparing the update'),
      facts: last,
    },
    {
      id: 'outcome',
      label: 'Outcome',
      title: 'Outcome',
      at: confirmedAt,
      note: confirmedAt
        ? 'Table confirmed for ' + attending.size
        : closedAt
          ? 'Closed without a table'
          : 'Confirming the table',
      facts: outcome,
    },
  ];
  const ended = !!closedAt || o.step === 'failed' || (o.step === 'done' && !confirmedAt);
  let open = true;
  return steps.map((step): Step => {
    if (step.at) return { ...step, state: 'done' };
    const head = open;
    open = false;
    if (ended && (head || step.id === 'outcome')) return { ...step, state: 'stopped' };
    if (head && live && events.some((e) => e.kind === 'review'))
      return { ...step, state: 'now', note: 'Organizer paused for review' };
    return { ...step, state: head && live ? 'now' : 'next' };
  });
}
