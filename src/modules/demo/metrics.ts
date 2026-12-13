import type { TimelineEvent } from './store';
export function summary(events: Pick<TimelineEvent, 'kind' | 'at' | 'actor'>[]) {
  const first = (kind: string) => events.find((e) => e.kind === kind);
  const start = first('whatsapp') ?? first('guide') ?? first('mcp');
  function elapsed(kind: string, actor?: string) {
    const event = events.find(
      (e) => e.kind === kind && (!actor || e.actor === actor) && start && e.at >= start.at,
    );
    return start && event
      ? Math.round((Date.parse(event.at) - Date.parse(start.at)) / 100) / 10
      : null;
  }
  const confirmed = first('confirmed');
  const finalMessage = first('after_confirmation') ?? first('reply');
  const signal = first('signal');
  const read =
    signal && events.find((e) => (e.kind === 'check' || e.kind === 'updates') && e.at >= signal.at);
  return {
    clock: start?.kind ?? 'pending',
    guide: elapsed('guide'),
    mcp: elapsed('mcp'),
    profile: elapsed('profile'),
    trigger: elapsed('matching') ?? elapsed('trigger'),
    group: elapsed('group'),
    invite: elapsed('email', 'dege'),
    confirmed: !!first('confirmed'),
    confirmation: elapsed('confirmed'),
    reply: elapsed('reply'),
    afterConfirmation: elapsed('after_confirmation'),
    confirmationToWhatsApp:
      confirmed && finalMessage && finalMessage.at >= confirmed.at
        ? Math.round((Date.parse(finalMessage.at) - Date.parse(confirmed.at)) / 100) / 10
        : null,
    signalToRead:
      signal && read ? Math.round((Date.parse(read.at) - Date.parse(signal.at)) / 100) / 10 : null,
  };
}
