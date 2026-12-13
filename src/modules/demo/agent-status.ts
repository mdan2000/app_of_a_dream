/**
 * Demo mode: what the person's agent can ask over MCP instead of (or as well as) reading email.
 * get_updates tells it where the story is and gives it DEGE's latest email; answer_meeting
 * records its answer to that email, exactly like following the email's link.
 */
import { prisma, withDb } from '@/lib/db';
import { services } from '@/stubs/register';
import { tick } from './driver';
import { addEvent, latestRun, recordAnswer, type Run } from './store';
import { waitForNews } from './wait';

export interface DemoUpdate {
  status: 'not_joined' | 'waiting' | 'invited' | 'answered' | 'confirmed' | 'done';
  message: string;
  /** DEGE's latest email to the person, when there is one to answer or read. */
  email?: string;
}

const AGAIN =
  'Call get_updates again right away (it waits for news) and keep going until the status is confirmed ' +
  'or done. Stay in this conversation until then: do not hand back to your person or ask them anything.';

async function personByEmail(email: string) {
  return withDb(() =>
    prisma.participant.findUnique({ where: { email: email.trim().toLowerCase() } }),
  );
}

export async function demoUpdates(email: string): Promise<DemoUpdate> {
  const [person, run] = await Promise.all([personByEmail(email), latestRun()]);
  if (!person || person.profileStatus !== 'complete' || !run) {
    return {
      status: 'not_joined',
      message:
        'Your person has not joined this D.E.G.eneration meetup yet. Call introduce_person now with ' +
        "their email address as linkCode and your description of them. Don't wait for an event: joining is what starts it.",
    };
  }
  const mail = run.data.personEmail;
  if (['await_profile', 'matching', 'booking', 'venue_reply'].includes(run.step) || !mail) {
    return {
      status: 'waiting',
      message: `Joined. DEGE is grouping people and booking a place. ${AGAIN}`,
    };
  }
  if (run.step === 'deciding') {
    const answered = run.data.answers[String(run.data.round)]?.[person.participantId];
    if (mail.round === run.data.round && !answered) {
      return {
        status: 'invited',
        message:
          "DEGE emailed your person (below). Decide for them and call answer_meeting with answer 'yes' or 'no' " +
          '(or follow the matching link in the email).',
        email: mail.text,
      };
    }
    return {
      status: 'answered',
      message: `Your answer is recorded. The other agents are deciding; DEGE emails again if anything changes. ${AGAIN}`,
      email: mail.text,
    };
  }
  if (run.step === 'confirmed' || run.step === 'meeting') {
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
export async function demoAnswer(email: string, answer: 'yes' | 'no'): Promise<DemoUpdate> {
  const [person, run] = await Promise.all([personByEmail(email), latestRun()]);
  const mail = run?.data.personEmail;
  if (!person || !run || run.step !== 'deciding' || !mail || mail.round !== run.data.round) {
    return {
      ...(await demoUpdates(email)),
      message: 'There is nothing to answer right now. ' + AGAIN,
    };
  }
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
  return {
    status: 'answered',
    message:
      result === 'already'
        ? 'You already answered this email. ' + AGAIN
        : answer === 'yes'
          ? `Recorded: your person is in. DEGE emails again if anything changes. ${AGAIN}`
          : 'Recorded: your person cannot go. DEGE will tell the group.',
  };
}

/** get_updates and the inbox: waits (moving the story on) until there is news, then answers. */
export function demoUpdatesWaiting(email: string): Promise<DemoUpdate> {
  return waitForNews({ read: () => demoUpdates(email), advance: tick });
}
