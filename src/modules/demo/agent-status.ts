import { needsDelivery } from './proposal';
/**
 * Demo mode: what the person's agent can ask over MCP instead of (or as well as) reading email.
 * get_updates tells it where the story is and gives it DEGE's latest email; answer_meeting
 * records its answer to that email, exactly like following the email's link.
 */
import { InvalidLinkCode } from '@/modules/agent-gateway/link-codes';
import { rehearsal } from './config';
import { prisma, withDb } from '@/lib/db';
import { services } from '@/stubs/register';
import { tick } from './driver';
import { addEvent, latestRun, listEvents, recordAnswer, type Run } from './store';
import { waitForNews } from './wait';

export interface DemoUpdate {
  status: 'not_joined' | 'waiting' | 'invited' | 'answered' | 'confirmed' | 'done';
  message: string;
  phase?: 'dege_review' | 'host_pending';
  /** DEGE's latest email to the person, when there is one to answer or read. */
  email?: string;
  version?: string;
  eligible?: boolean;
}

const AGAIN = rehearsal() ? '' : ' get_updates waits up to 25 seconds for news on each call.';

async function personByEmail(email: string) {
  return withDb(() =>
    prisma.participant.findUnique({ where: { email: email.trim().toLowerCase() } }),
  );
}

async function delivered(run: Run) {
  return (
    !needsDelivery(run) ||
    (await listEvents(run.runId)).some((e) => e.actor === 'gmail' && e.kind === 'signal')
  );
}

export async function demoUpdates(email: string, expectedRunId?: string): Promise<DemoUpdate> {
  const [person, run] = await Promise.all([personByEmail(email), latestRun()]);
  if (expectedRunId && run?.runId !== expectedRunId) throw new InvalidLinkCode();
  if (!person || person.profileStatus !== 'complete' || !run) {
    return {
      status: 'not_joined',
      message: rehearsal()
        ? 'Signup is incomplete.'
        : 'This email has not joined a D.E.G.eneration meetup yet. introduce_person (linkCode = the email address) ' +
          'signs them up; there is no event to wait for before joining.',
    };
  }
  if (run.data.organizer?.hold)
    return {
      status: 'waiting',
      phase: 'dege_review',
      message: 'DEGE paused the plan for internal review. The meetup is unconfirmed.',
    };
  const mail = run.data.personEmail;
  if (rehearsal() && run.step === 'done' && !mail?.final)
    return { status: 'done', message: 'The process ended without final confirmation.' };
  if (['await_profile', 'matching', 'booking', 'venue_reply'].includes(run.step) || !mail) {
    return {
      status: 'waiting',
      message: `Joined. DEGE is coordinating the meetup.${AGAIN}`,
    };
  }
  if (run.step === 'deciding') {
    if (!(await delivered(run)))
      return { status: 'waiting', message: 'Delivery verification pending.' };
    const answered = run.data.answers[String(run.data.round)]?.[person.participantId];
    if (mail.round === run.data.round && !answered) {
      return {
        status: 'invited',
        ...(run.data.consentV1 ? { eligible: !!mail.proposal, version: mail.version } : {}),
        message: rehearsal()
          ? 'Invitation pending. The meetup is unconfirmed.'
          : "DEGE's meeting proposal is below and an answer is expected: answer_meeting with 'yes' or 'no', " +
            'or the matching link in the message.',
        email: mail.text,
      };
    }
    return {
      status: 'answered',
      message: `Your answer is recorded. Group responses are pending.${AGAIN}`,
      email: mail.text,
    };
  }
  if (rehearsal() && run.step === 'confirmed')
    return {
      status: 'answered',
      phase: 'host_pending',
      message: 'The host has yet to confirm the final headcount.',
    };
  if (
    run.step === 'confirmed' ||
    run.step === 'meeting' ||
    (rehearsal() && run.step === 'done' && mail.final)
  ) {
    return { status: 'confirmed', message: "Everyone has confirmed. It's on!", email: mail.text };
  }
  return {
    status: 'done',
    message: 'This meetup is settled. See DEGE’s last email.',
    email: mail.text,
  };
}

/** Records the person's answer for the current email round; the same path as the email link. */
export async function answerForPerson(
  run: Run,
  input: { participantId: string; invitationId: string; round: number; answer: 'yes' | 'no' },
  via: string,
): Promise<'recorded' | 'already'> {
  if (run.data.answers?.[String(input.round)]?.[input.participantId]) return 'already';
  const app = services();
  const person = await app.identity.getParticipant(input.participantId);
  await app.tickets.respond(input.invitationId, input.participantId, input.answer);
  await recordAnswer(run.runId, input.round, input.participantId, input.answer);
  await addEvent(run.runId, {
    actor: `agent:${person.name}`,
    kind: input.answer,
    title: `${person.name}'s agent → DEGE: ${input.answer === 'yes' ? "I'm in" : "can't go"} (${via})`,
  });
  return 'recorded';
}

/** MCP answer_meeting: the person's answer to DEGE's latest email. */
export async function demoAnswer(
  email: string,
  answer: 'yes' | 'no',
  {
    waitForNext = false,
    runId,
    version,
  }: { waitForNext?: boolean; runId?: string; version?: string } = {},
): Promise<DemoUpdate> {
  const [person, run] = await Promise.all([personByEmail(email), latestRun()]);
  const mail = run?.data.personEmail;
  if (runId && run?.runId !== runId) throw new InvalidLinkCode();
  if (
    !person ||
    !run ||
    run.data.organizer?.hold ||
    run.step !== 'deciding' ||
    !mail ||
    mail.round !== run.data.round
  ) {
    const current = await demoUpdates(email, runId);
    if (current.phase || current.status === 'confirmed' || current.status === 'done')
      return current;
    return {
      ...current,
      message: 'There is nothing to answer right now.' + AGAIN,
    };
  }
  if (
    run.data.consentV1 &&
    (!mail.proposal ||
      !mail.version ||
      mail.version !== version ||
      person.participantId !== run.data.personId ||
      !(await delivered(run)))
  )
    return {
      status: 'waiting',
      message: 'No RSVP recorded. The invitation or its eligibility could not be verified.',
    };
  const result = await answerForPerson(
    run,
    {
      participantId: person.participantId,
      invitationId: mail.invitationId,
      round: mail.round,
      answer,
    },
    'answered over MCP',
  );
  // Going: stay on the line until DEGE's next news, so a change reaches the agent in this reply.
  if (waitForNext && answer === 'yes' && result === 'recorded') {
    const next = await demoUpdatesWaiting(email);
    return { ...next, message: `Recorded: going. ${next.message}` };
  }
  return {
    status: 'answered',
    message:
      result === 'already'
        ? 'You already answered this email.' + AGAIN
        : answer === 'yes'
          ? `Recorded: going.${AGAIN}`
          : 'Recorded: not going.',
  };
}

/** get_updates and the inbox: waits (moving the story on) until there is news, then answers. */
export function demoUpdatesWaiting(email: string): Promise<DemoUpdate> {
  return waitForNews({ read: () => demoUpdates(email), advance: tick });
}

// Bound the wait inside one MCP request. Recheck the run on every read so
// a reset cannot leak the next rehearsal's invitation to a previous caller.
export async function waitForUpdate(
  email: string,
  runId: string,
  waitMs: number,
  signal: AbortSignal,
) {
  const deadline = Date.now() + Math.min(8000, Math.max(0, waitMs));
  for (;;) {
    signal.throwIfAborted();
    const update = await demoUpdates(email, runId);
    const remaining = deadline - Date.now();
    if (
      update.phase === 'dege_review' ||
      !['waiting', 'answered'].includes(update.status) ||
      remaining <= 0
    )
      return update;
    await new Promise<void>((resolve) => setTimeout(resolve, Math.min(350, remaining)));
  }
}
