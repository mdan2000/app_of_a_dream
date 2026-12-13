import { tableName } from '@/modules/demo/shakers';
import { correspondence, journey } from './journey';
import { exchanges, leaks } from './exchange';
import type { State } from '@/components/demo/control-room';
import { FOUNDER_TABLE } from '@/modules/demo/people';
import type { Meeting } from './proposals';

export function activeMeeting({ run, events }: State): Meeting | null {
  if (!run || !events.some((e) => ['whatsapp', 'mcp', 'profile', 'group'].includes(e.kind)))
    return null;
  const { office, provider } = run as typeof run & { office?: boolean; provider?: boolean };
  const first = (kind: string) => events.find((e) => e.kind === kind);
  const profile = events
    .find((e) => e.kind === 'profile' && e.actor === 'agent:Alex')
    ?.body?.split('\n')
    .filter((line) => !leaks(line))
    .join('\n');
  const city = profile?.match(/^City: (.+)$/m)?.[1] ?? 'Pending';
  const group = events.find(
    (e) => e.kind === 'group' && e.title.split(': ')[1]?.split(', ').includes('Alex'),
  );
  const names = group?.title.split(': ')[1]?.split(', ') ?? ['Alex'];
  const decisions: Record<string, string>[] = [];
  for (const event of events) {
    if (event.kind === 'group' && event === group) decisions.push({});
    if (event.kind === 'update') decisions.push({});
    if (decisions.length && ['yes', 'no'].includes(event.kind)) {
      const who = event.actor.slice(6);
      if (names.includes(who))
        decisions.at(-1)![who] = event.kind === 'yes' ? 'Accepted' : 'Declined';
    }
  }
  const options = { names, provider, step: run.step };
  const steps = journey(events, options);
  const invited = steps.some((step) => step.id === 'invite-1' && step.facts.length);
  const updated = steps.find((step) => step.id === 'host-final')?.at;
  const revised = events.findLastIndex((e) => e.kind === 'update');
  const final = first('confirmed')?.title.split(': ')[1]?.split(', ');
  const guests = names.map((name) => {
    const person = FOUNDER_TABLE.find((p) => p.name === name);
    const answers = events.filter((e) => e.actor === 'agent:' + name);
    const declined = answers.some((e) => e.kind === 'no');
    const yes = events
      .slice(revised + 1)
      .some((e) => e.kind === 'yes' && e.actor === 'agent:' + name);
    return {
      name,
      interest:
        person?.interestsGoals ??
        profile?.match(/^Interests: (.+)$/m)?.[1] ??
        'Waiting for profile',
      offer: person?.helpWith ?? '',
      status: declined
        ? 'Declined'
        : final?.includes(name)
          ? 'Confirmed'
          : yes
            ? 'Accepted'
            : invited
              ? 'Pending'
              : group
                ? 'Matched'
                : 'Matching',
    };
  });
  const status = first('confirmed')
    ? 'Confirmed'
    : first('review')
      ? 'Paused'
      : run.step === 'failed'
        ? 'Stopped'
        : run.step === 'done'
          ? 'Closed'
          : group
            ? 'Coordinating'
            : profile
              ? 'Matching'
              : 'Connecting';
  const atShakers = office || first('venue')?.title.includes('→ Shakers');
  const mail = atShakers ? correspondence(events, options) : [];
  const log = events
    .filter((e) => !leaks(e.title) && (e.kind !== 'group' || e === group))
    .filter((e) =>
      ['profile', 'group', 'venue', 'booked', 'yes', 'no', 'update', 'confirmed', 'mcp'].includes(
        e.kind,
      ),
    )
    .map(
      (e) =>
        new Date(e.at).toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid' }) +
        '  ' +
        (e.kind === 'mcp' ? 'Alex’s agent connected' : e.title),
    )
    .reverse();
  return {
    id: 'DEGE-' + run.runId.slice(-6).toUpperCase(),
    source: 'Instinct',
    mail,
    steps,
    provider,
    threads: exchanges(events, names),
    decisions,
    placeStatus: first('review')
      ? 'Paused for review'
      : updated
        ? 'Headcount confirmed'
        : steps.find((step) => step.id === 'host-final')?.state === 'now'
          ? 'Updating headcount'
          : first('booked') || first('provider_initial')
            ? 'Initial booking'
            : first('venue')
              ? provider && !mail.length
                ? 'Preparing request'
                : 'Request sent'
              : 'Awaiting group',
    title: group ? (atShakers ? tableName : 'Founders’ dinner') : 'Alex · Networking request',
    detail:
      (provider
        ? 'Instinct via MCP · Simulated guests and test host'
        : 'Instinct via MCP · Simulated guests and venue') +
      (group ? ' · Invitation ' + (run.round + 1) : ''),
    status,
    city,
    guests,
    venue: atShakers
      ? 'Shakers'
      : (first('venue')?.title.match(/→ (.+)'s agent/)?.[1] ?? 'Pending'),
    log,
  };
}
