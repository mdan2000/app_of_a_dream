type Event = { at: string; actor: string; kind: string; title?: string; body?: string | null };
/** How a line is known: an exchange the run recorded, a simulation, or a private channel. */
export type Origin = 'recorded' | 'simulated' | 'private';
export type Entry = {
  at: string;
  version: number;
  inbound: boolean;
  text: string;
  detail?: string;
  fields?: [string, string][];
  tool?: string;
  origin?: Origin;
  technical: boolean;
};
export type Threads = Record<string, Entry[]>;

/** Exclude contact details, links and run keys from rendered excerpts. */
export const leaks = (text: string) =>
  /@|https?:|www\.|[a-z0-9]{24}|\bDEGE-[a-z0-9]{6}\b|\+?\d(?:[ .()-]*\d){8}/i.test(text);

const PRIVATE = 'Private chat · timestamp only';
// The profile fields DEGE matches on. Budget and comfort stay out of the console.
const PROFILE: [RegExp, string][] = [
  [/^City: (.+)$/, 'City'],
  [/^Interests: (.+)$/, 'Looking for'],
  [/^Free: (.+)$/, 'Free'],
  [/· Group: (.+)$/, 'Group size'],
];

// Build a per-recipient account from the event stream. Shared inbox samples
// are addressed to the first simulated guest, never reuse that person's text.
export function exchanges(events: Event[], names: string[], archive = false): Threads {
  const threads: Threads = Object.fromEntries(names.map((name) => [name, []]));
  const attending = new Set(names);
  let version = 0,
    final = false,
    read = -1,
    waiting = false,
    acknowledged = 0;
  let left: string[] = [];
  const invited = new Set<string>();
  const replies = new Map<string, Entry>();
  for (const event of events) {
    const { kind, actor, at } = event;
    const title = archive ? '' : (event.title ?? '');
    const body = archive ? '' : (event.body ?? '');
    function put(name: string, inbound: boolean, text: string, more: Partial<Entry> = {}) {
      if (names.includes(name))
        threads[name]!.push({ at, version, inbound, text, technical: false, ...more });
    }
    // The person's own chat with their agent is private: only its timestamps are kept.
    if (kind === 'whatsapp')
      put('Alex', true, 'WhatsApp request', { detail: PRIVATE, origin: 'private' });
    if (kind === 'reply')
      put('Alex', true, 'WhatsApp reply', { detail: PRIVATE, origin: 'private' });
    if (kind === 'after_confirmation')
      put('Alex', true, 'WhatsApp follow-up', { detail: PRIVATE, origin: 'private' });
    // DEGE's own steps between the profile and the first invitation. They are
    // filed under onboarding (version 0) so the account stays chronological.
    if (actor === 'dege' && kind === 'matching')
      put('Alex', false, 'Matching started', {
        version: 0,
        detail: title.match(/^DEGE is grouping (\d+ people)/)?.[1],
        origin: 'recorded',
      });
    if (kind === 'group' && (!title || title.split(': ')[1]?.split(', ').includes('Alex'))) {
      put('Alex', false, 'Group formed', {
        version: 0,
        detail: names.join(', '),
        origin: 'recorded',
      });
      version = 1;
    }
    if (kind === 'update') {
      version++;
      invited.clear();
      replies.clear();
      if (attending.has('Alex'))
        put('Alex', false, 'Group changed', {
          detail: left.join(' and '),
          origin: 'recorded',
        });
    }
    if (kind === 'confirmed') {
      final = true;
      if (attending.has('Alex'))
        put('Alex', false, 'Table confirmed', {
          detail: [...attending].join(', '),
          origin: 'recorded',
        });
    }
    if (actor === 'agent:Alex') {
      if (kind === 'mcp')
        put('Alex', true, 'Agent connected', {
          tool: title.match(/MCP (introduce_person|answer_questions)$/)?.[1],
          origin: 'recorded',
        });
      if (kind === 'profile') {
        const fields = PROFILE.flatMap(([pattern, label]): [string, string][] => {
          const value = body
            .split('\n')
            .map((line) => line.match(pattern)?.[1])
            .find(Boolean);
          return value && value !== '-' && !leaks(value) ? [[label, value.slice(0, 240)]] : [];
        });
        put('Alex', true, 'Networking profile received', {
          fields: fields.length ? fields : undefined,
          origin: 'recorded',
        });
      }
      if (kind === 'check')
        put('Alex', true, 'Requested an update', { tool: 'get_updates', technical: true });
    }
    if (kind === 'updates' && actor === 'dege') {
      const status = title.match(/→ (waiting|answered|invited|confirmed|done|not_joined)$/)?.[1];
      // The first poll that returns a new invitation is when it reached the agent.
      const delivered =
        (status === 'invited' && version > 0 && version > read) ||
        (status === 'confirmed' && final && read < Infinity);
      if (status === 'waiting' && !waiting && !final) {
        waiting = true;
        put('Alex', false, 'Joined · waiting for a group or venue', {
          version: 0,
          tool: 'get_updates',
          origin: 'recorded',
        });
      } else if (
        status === 'answered' &&
        version > acknowledged &&
        threads.Alex?.some((entry) => entry.version === version && entry.text === 'Accepted')
      ) {
        acknowledged = version;
        put('Alex', false, 'Answer recorded for invitation ' + version, {
          tool: 'get_updates',
          origin: 'recorded',
        });
      } else if (delivered) {
        read = status === 'invited' ? version : Infinity;
        put('Alex', false, status === 'invited' ? 'Invitation read' : 'Final table read', {
          tool: 'get_updates',
          origin: 'recorded',
        });
      } else
        put('Alex', false, status ? 'Status returned · ' + status : 'Status returned', {
          tool: 'get_updates',
          technical: true,
        });
    }
    if (kind === 'invitation' && version && !archive) {
      const name = title.match(/^DEGE → (.+)$/)?.[1];
      if (name && attending.has(name) && name !== 'Alex') {
        invited.add(name);
        const detail = body
          .split('\n')
          .filter(
            (line) => /^(Hi |When: |Where: |Price: |Who is coming: )/.test(line) && !leaks(line),
          )
          .join('\n');
        put(
          name,
          false,
          (version === 1 ? 'Invitation' : 'Revised invitation') +
            ' · ' +
            attending.size +
            ' guests',
          { detail, origin: 'simulated' },
        );
      }
    }
    if (kind === 'guest_message' && actor.startsWith('agent:')) {
      const name = actor.slice(6);
      if (invited.has(name)) {
        put(name, true, 'Guest reply', {
          detail: leaks(body) ? undefined : body.slice(0, 350),
          origin: 'simulated',
        });
        replies.set(name, threads[name]!.at(-1)!);
      }
    }
    if (kind === 'email' && version) {
      const summary = final ? 'Final table' : version === 1 ? 'Invitation' : 'Revised invitation';
      const text = summary + ' · ' + attending.size + ' guests';
      const change = !final && left.length ? left.join(' and ') + ' withdrew. ' : '';
      const origin: Origin | undefined = archive ? undefined : 'simulated';
      if (
        actor === 'dege' &&
        attending.has('Alex') &&
        (archive || title.startsWith('Simulated inbox:'))
      ) {
        const lines = body
          .split('\n')
          .filter((l) => /^(Hi Alex,|When: |Where: |Price: |Who is coming: )/.test(l) && !leaks(l));
        put('Alex', false, text, {
          detail: lines.join('\n') || change + [...attending].join(', '),
          origin,
        });
      }
      if (actor === 'email') {
        for (const name of attending)
          if (
            name !== 'Alex' &&
            !invited.has(name) &&
            (archive ||
              title
                .match(/^DEGE emailed (.+) \(their agents/)?.[1]
                ?.split(', ')
                .includes(name))
          )
            put(name, false, text, { detail: change + [...attending].join(', '), origin });
        left = [];
      }
    }
    if ((kind === 'yes' || kind === 'no') && actor.startsWith('agent:')) {
      const name = actor.slice(6);
      if (!attending.has(name)) continue;
      const reason = name === 'Alex' || leaks(body) ? '' : body.slice(0, 350);
      const reply = replies.get(name);
      const decision = kind === 'yes' ? 'Accepted' : 'Declined';
      if (reply) reply.text = decision;
      else
        put(name, true, decision, {
          detail: reason,
          tool: title.includes('answered over MCP') ? 'answer_meeting' : undefined,
          origin: name === 'Alex' ? 'recorded' : archive ? undefined : 'simulated',
        });
      if (kind === 'no') {
        attending.delete(name);
        left.push(name);
      }
    }
  }
  return threads;
}

export type Line =
  | { kind: 'section'; id: string; title: string }
  | {
      kind: 'step';
      at: string;
      text: string;
      detail?: string;
      tool?: string;
      quiet?: boolean;
      hidden?: boolean;
      faces?: string[];
    }
  | { kind: 'milestone'; at: string; text: string; detail: string }
  | { kind: 'receipt'; at: string; text: string; tool?: string }
  | { kind: 'waiting'; text: string }
  | { kind: 'match' }
  | { kind: 'outcome'; text: string; gone: boolean }
  | {
      kind: 'message';
      entry: Entry;
      lead: string;
      body?: string;
      fields?: [string, string][];
      facts?: [string, string][];
      going?: string[];
      decision?: 'yes' | 'no';
      scripted?: boolean;
    };

/** When the agent's complete networking profile reached DEGE, if the run recorded it. */
export function onboardedAt(entries: Entry[]) {
  return entries.find((e) => e.inbound && e.text === 'Networking profile received')?.at;
}

// Turn one recipient's entries into the readable account: onboarding first,
// then matching and one section per invitation. Nothing here adds a turn the
// run did not record; `milestone`, `match` and `outcome` are derived notes and
// are labelled as such where they are drawn.
export function transcript(
  entries: Entry[],
  who: { name: string; agent: string; alex: boolean; archived: boolean; status: string },
): Line[] {
  const { name, agent, alex, archived, status } = who;
  const lines: Line[] = alex
    ? [{ kind: 'section', id: 'profile', title: 'Onboarding' }]
    : [{ kind: 'match' }];
  let version = 0,
    onboarded = false;
  const open = (id: string, title: string) => {
    if (!lines.some((line) => line.kind === 'section' && line.id === id))
      lines.push({ kind: 'section', id, title });
  };
  for (const e of entries) {
    const closing = e.text === 'Table confirmed' || e.text.startsWith('Final table');
    if (closing) open('outcome', 'Final table');
    else if (!e.technical && e.origin !== 'private' && e.version > version) {
      version = e.version;
      open('invite-' + version, 'Invitation ' + version + (version > 1 ? ' · revised' : ''));
    }
    if (e.technical) {
      lines.push({
        kind: 'step',
        at: e.at,
        text: e.inbound ? agent + ' asked for an update' : e.text,
        tool: e.tool,
        quiet: true,
      });
    } else if (e.origin === 'private') {
      lines.push({
        kind: 'step',
        at: e.at,
        text:
          e.text === 'WhatsApp request'
            ? 'Request sent to ' + agent + ' on WhatsApp'
            : e.text === 'WhatsApp reply'
              ? agent + ' replied on WhatsApp'
              : agent + ' messaged ' + name + ' on WhatsApp',
        detail: e.detail,
        hidden: true,
        quiet: true,
      });
    } else if (e.text === 'Agent connected') {
      const lead =
        e.tool === 'introduce_person'
          ? 'Introduced ' + name + ' to DEGE'
          : e.tool === 'answer_questions'
            ? 'Answered DEGE’s profile questions'
            : 'Connected to DEGE';
      const last = lines.at(-1);
      // Repeated calls of the same tool read as one turn.
      if (last?.kind === 'message' && last.lead === lead) continue;
      lines.push({ kind: 'message', entry: e, lead });
    } else if (e.text === 'Networking profile received') {
      if (e.fields)
        lines.push({ kind: 'message', entry: e, lead: 'Networking profile', fields: e.fields });
      else
        lines.push({
          kind: 'step',
          at: e.at,
          text: agent + ' sent ' + name + '’s networking profile',
          detail: archived ? 'Text not kept in the archive' : undefined,
        });
      if (!onboarded)
        lines.push({
          kind: 'milestone',
          at: e.at,
          text: 'Onboarding complete',
          detail: 'DEGE has the profile it needs to match ' + name + '.',
        });
      onboarded = true;
    } else if (e.text === 'Matching started') {
      open('matching', 'Matching');
      lines.push({ kind: 'step', at: e.at, text: 'DEGE started matching', detail: e.detail });
    } else if (e.text === 'Group formed') {
      open('matching', 'Matching');
      lines.push({
        kind: 'step',
        at: e.at,
        text: 'DEGE formed the group',
        faces: e.detail?.split(', '),
      });
      lines.push({ kind: 'match' });
    } else if (e.text === 'Group changed') {
      lines.push({
        kind: 'step',
        at: e.at,
        text: e.detail ? e.detail + ' withdrew' : 'The group changed',
        detail: 'DEGE asked everyone else again.',
      });
    } else if (e.text === 'Table confirmed') {
      lines.push({
        kind: 'step',
        at: e.at,
        text: 'DEGE confirmed the table',
        faces: e.detail?.split(', '),
      });
    } else if (e.text === 'Invitation read' || e.text === 'Final table read') {
      lines.push({
        kind: 'receipt',
        at: e.at,
        text:
          agent + ' retrieved the ' + (e.text === 'Invitation read' ? 'invitation' : 'final table'),
        tool: e.tool,
      });
    } else if (e.text === 'Accepted' || e.text === 'Declined') {
      const scripted = !!e.detail?.endsWith('(scripted)');
      lines.push({
        kind: 'message',
        entry: e,
        lead: name + (e.text === 'Accepted' ? ' accepted' : ' declined'),
        body: e.detail?.replace(/\s*\(scripted\)$/, '') || undefined,
        decision: e.text === 'Accepted' ? 'yes' : 'no',
        scripted,
      });
    } else if (!e.inbound && e.detail) {
      const rows = e.detail.split('\n');
      const facts = rows
        .map((row) => row.match(/^(When|Where|Price|Who is coming): (.+)$/))
        .filter((m): m is RegExpMatchArray => m !== null)
        .map((m): [string, string] => [m[1]!, m[2]!]);
      const letter = rows.filter((row) => !/^(When|Where|Price|Who is coming): /.test(row));
      // Simulated guests get the roster, not a letter: "X withdrew. A, B, C".
      const roster = rows.length === 1 && !e.detail.startsWith('Hi ');
      const change = roster ? e.detail.match(/^(.+ withdrew\.) /)?.[1] : undefined;
      lines.push({
        kind: 'message',
        entry: e,
        lead: e.text,
        body: roster ? change : letter.join('\n') || undefined,
        facts: facts.length ? facts : undefined,
        going: roster ? e.detail.slice(change ? change.length + 1 : 0).split(', ') : undefined,
      });
    } else lines.push({ kind: 'message', entry: e, lead: e.text, body: e.detail || undefined });
  }
  if (alex && !onboarded && !archived)
    lines.push({
      kind: 'waiting',
      text: entries.some((e) => e.origin !== 'private')
        ? 'Waiting for ' + name + '’s networking profile'
        : 'Waiting for ' + agent + ' to connect',
    });
  if (status === 'Pending' && !archived && version)
    lines.push({
      kind: 'waiting',
      text: 'Waiting for ' + name + ' to answer invitation ' + version,
    });
  if (status === 'Confirmed')
    lines.push({ kind: 'outcome', text: name + ' is at the final table', gone: false });
  if (status === 'Declined' || status === 'Out')
    lines.push({ kind: 'outcome', text: name + ' withdrew from the table', gone: true });
  return lines;
}
