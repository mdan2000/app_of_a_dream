import { pendingProposal } from '../demo/proposal';
import { prisma } from '@/lib/db';
import { services } from '@/stubs/register';
import { addEvent, listEvents, type Run, type Step } from '@/modules/demo/store';
import { emailText, type EmailKind } from '@/modules/demo/emails';
import { choose, type Agent, type Table } from './agent';
import type { GuestInbox } from './guests';
import { sendOnce, type Mail, type Receipt } from './mail';

export interface Organizer {
  agent: Agent;
  inbox: GuestInbox;
  mail: Mail;
}

export interface Session {
  initial?: Receipt;
  final?: Receipt;
  seen?: string;
  hold?: string;
  left?: string[];
  request?: string;
}

type Publish = (kind: EmailKind, left: string[]) => Promise<void>;

export async function organize(run: Run, ports: Organizer, publish: Publish): Promise<Step> {
  const { data, runId } = run;
  const state = data.organizer!;
  const ticket = await prisma.meetingTicket.findUniqueOrThrow({
    where: { ticketId: data.ticketId! },
    include: { group: true, invitations: { include: { participant: true } } },
  });
  const venue = await prisma.venue.findUniqueOrThrow({ where: { venueId: data.venueId! } });
  const event = (actor: string, kind: string, title: string, body?: string) =>
    addEvent(runId, { actor, kind, title, body });
  async function hold(reason: string) {
    state.hold = reason;
    await event('system', 'review', 'Organizer paused', reason);
    return run.step;
  }
  if (ticket.status === 'cancelled') return 'done';
  const ids = ticket.group.memberIds;
  const members = await prisma.participant.findMany({
    where: { participantId: { in: ids } },
    orderBy: { participantId: 'asc' },
  });
  // A decline can remove a member from the group before the round closes.
  const current = ticket.invitations.filter(
    (i) =>
      !i.removedAt &&
      !Object.entries(data.answers).some(
        ([r, a]) => Number(r) < data.round && a[i.participantId] === 'no',
      ),
  );
  const guests =
    run.step === 'venue_reply'
      ? members.map((p) => p.name)
      : current.map((i) => i.participant.name);
  const table: Table = {
    venue: venue.name,
    when: ticket.group.slotDateTime.toISOString(),
    priceEUR: venue.pricePerPerson,
    guests,
  };
  if (guests.length < 3 || new Set(guests).size !== guests.length)
    return hold('Check guest count or duplicate names');
  if (run.step === 'venue_reply' || run.step === 'confirmed') {
    const phase = run.step === 'confirmed' ? 'final' : 'initial';
    const when = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid',
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(ticket.group.slotDateTime);
    const cost = table.priceEUR === 0 ? 'at no charge' : `for EUR ${table.priceEUR} per person`;
    const request = [
      ...(phase === 'final' ? ['Our final headcount is in.'] : []),
      `Can you confirm ${guests.length} guests would be welcome at ${table.venue} on ${when} (Madrid time) for a two-hour discussion about seed funding?`,
      `Could you provide a room and coffee ${cost}? Please reply directly to this email to let us know.`,
      'Thank you,\nThe DEGE team',
      'As agreed, this is a rehearsal. Please don’t reserve space. Replies are processed by DEGE’s AI organizer.',
    ].join('\n\n');
    if (
      phase === 'final' &&
      current.some(
        (i) =>
          i.response !== 'yes' || data.answers[String(data.round)]?.[i.participantId] !== 'yes',
      )
    )
      return hold('Missing current approval');
    if (!state[phase]) {
      if (phase === 'initial') {
        const action = await choose(ports.agent, { event: 'group_formed', table });
        if (action.name === 'review') return hold(action.reason!);
      }
      // Before the final send, seen still identifies the host reply that approved the table.
      const approval =
        phase === 'final' && state.initial && state.seen
          ? { initial: state.initial, replyId: state.seen }
          : undefined;
      if (phase === 'final' && !approval) return hold('Missing initial host approval');
      state.request = request;
      await event('dege', 'venue', 'DEGE → ' + venue.name + ' · ' + phase, request);
      state[phase] = await sendOnce(ports.mail, runId, phase, request, approval);
      return phase === 'initial' ? 'venue_reply' : 'confirmed';
    }
    if (state.request !== request) return hold('Meeting terms changed since the host request');
    const reply = await ports.mail.latest(state[phase]);
    data.nextAt = Date.now() + 3000;
    if (!reply || reply.id === state.seen) return run.step;
    await event('venue', 'host_message', 'Host reply · ' + phase, reply.text);
    const action = await choose(ports.agent, {
      event: 'host_reply',
      phase,
      table,
      request,
      reply: reply.text,
    });
    state.seen = reply.id;
    if (action.name === 'review') return hold(action.reason!);
    if (action.name === 'wait') {
      await event('dege', 'wait', 'Waiting for host clarification', action.reason);
      return run.step;
    }
    await event(
      'venue',
      'provider_' + phase,
      'Host confirmed ' + guests.length + ' guests',
      reply.text,
    );
    if (phase === 'final') {
      await event('dege', 'confirmed', 'Everyone left is in: ' + guests.join(', '));
      await publish('final', []);
      return 'done';
    }
    const result = await services().tickets.approveMeeting(ticket.ticketId, venue.venueId);
    if (result.status !== 'approved' || result.removed.length)
      return hold('Meeting approval changed or failed');
    data.answers['0'] = {};
    await publish('invite', []);
    return 'deciding';
  }
  if (run.step !== 'deciding') throw Error('Unexpected organizer phase');
  if (!current.some((i) => i.participantId === data.personId))
    return hold('Missing personal agent invitation');
  if (!data.consentV1 || !data.personEmail?.proposal || !data.personEmail.version)
    return hold('Missing eligible, versioned invitation');
  if (!data.directMcp && data.round === 0) {
    const events = await listEvents(runId);
    if (!events.some((e) => e.actor === 'gmail' && e.kind === 'signal')) {
      const draft = pendingProposal(run, runId, events);
      const receipt = await sendOnce(ports.mail, runId, 'signal', draft.body);
      if (!(await ports.mail.delivered(receipt, draft.subject, draft.issued))) {
        data.nextAt = Date.now() + 3000;
        return 'deciding';
      }
      await event('gmail', 'signal', 'Gmail · proposal delivery verified');
    }
  }
  const answers = data.answers[String(data.round)]!;
  const pending = current.filter(
    (i) => i.participantId !== data.personId && !answers[i.participantId],
  );
  if (pending.length) {
    const messages = await Promise.all(
      pending.map(async (i) => {
        const to = i.participant.name;
        const text = emailText({
          kind: data.round ? 'update' : 'invite',
          to: { name: to, email: '' },
          going: guests,
          left: state.left ?? [],
          meeting: {
            venueName: venue.name,
            when: table.when,
            pricePerPerson: table.priceEUR,
            address: venue.address,
            mapUrl: venue.mapUrl ?? '',
          },
        });
        await event('dege', 'invitation', 'DEGE → ' + to, text);
        const message = await ports.inbox({ to, text, table, round: data.round });
        if (message.from !== to || !message.text.trim()) throw Error('Unexpected guest message');
        await event('agent:' + to, 'guest_message', to + ' → DEGE', message.text);
        return message;
      }),
    );
    await event(
      'email',
      'email',
      `DEGE emailed ${messages.map((m) => m.from).join(', ')} (their agents' inboxes)`,
    );
    const action = await choose(ports.agent, {
      event: 'guest_replies',
      table,
      round: data.round,
      messages,
    });
    if (!action.answers) return hold(action.reason!);
    for (const { from, answer } of action.answers) {
      const guest = pending.find((i) => i.participant.name === from)!;
      const result = await services().tickets.respond(
        guest.invitationId,
        guest.participantId,
        answer,
      );
      if (result.meetingCancelled) return 'done';
      if (result.response !== answer || result.outcome === 'refused')
        return hold('Meeting service rejected RSVP');
      answers[guest.participantId] = answer;
      await event(
        'agent:' + from,
        answer,
        from + ' → DEGE: ' + answer,
        messages.find((m) => m.from === from)!.text,
      );
    }
    return 'deciding';
  }
  if (!data.personId || !answers[data.personId]) return 'deciding';
  if (answers[data.personId] === 'no') return 'done';
  if (current.some((i) => i.response !== answers[i.participantId]))
    return hold('Invitation changed while collecting responses');
  const action = await choose(ports.agent, {
    event: 'round_complete',
    table,
    answers: Object.fromEntries(
      current.map((i) => [i.participant.name, answers[i.participantId]!]),
    ),
  });
  if (action.name === 'review') return hold(action.reason!);
  if (action.name === 'request_reconfirmation') {
    const left = current
      .filter((i) => answers[i.participantId] === 'no')
      .map((i) => i.participant.name);
    state.left = left;
    data.round++;
    data.answers[String(data.round)] = {};
    await event('dege', 'update', left.join(', ') + ' declined. Asking everyone else again.');
    await publish('update', left);
    return 'deciding';
  }
  return 'confirmed';
}
