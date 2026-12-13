import { coffeeProposal } from './proposal';
import { organize, type Organizer } from '../organizer/workflow';
import { shakers, tableName, requestFor } from './shakers';
import pacing from './pacing.json';
/**
 * The demo story, one step per tick. The control room calls tick() every ~2 s; each call does at
 * most one step and saves where it stopped, so it fits Vercel's short functions and survives a
 * reload. The steps:
 *
 *   await_profile  the person's own agent (Muse) fills their profile over MCP
 *   matching       DEGE adds the city's people and groups everyone (Claude)
 *   booking        DEGE picks a place and asks the place's agent (mocked)
 *   venue_reply    the place confirms; DEGE books it and emails the group
 *   deciding       every agent answers each email; a change sends a new email to the rest
 *   confirmed      everyone left said yes: the final email, the headcount to the place
 *   meeting        the meeting happens (fast-forwarded)
 */
import type { Slot as PrismaSlot } from '@prisma/client';
import type { City } from '@/contracts/identity';
import { getLlm } from '@/lib/llm/port';
import { runtimeConfig } from '@/lib/config';
import { prisma, withDb } from '@/lib/db';
import { log } from '@/lib/log';
import { BrevoEmailSender } from '@/modules/notifications/brevo';
import { notificationsConfig } from '@/modules/notifications/config';
import type { EmailSender } from '@/modules/notifications/types';
import { services } from '@/stubs/register';
import { signAnswer } from './answer-links';
import { decide } from './agents';
import { completeWithEstimates } from './complete';
import { demoPerson, personWaitMs, rehearsal } from './config';
import { demoEmail, emailText, type EmailKind } from './emails';
import {
  FOUNDER_TABLE,
  tableIntroductions,
  personaFor,
  SIM_PEOPLE,
  SIM_SLOTS,
  type Role,
} from './people';
import {
  addEvent,
  claimRun,
  latestRun,
  listEvents,
  saveRun,
  type Run,
  type RunData,
  type Step,
} from './store';

export const STEP_PAUSE_MS = rehearsal() ? pacing.decisionMs : 2_500;
const VENUE_THINK_MS = rehearsal() ? pacing.restaurantMs : 3_000;
/** How long a half-filled profile may sit before DEGE estimates the rest. */
const PARTIAL_GRACE_MS = 20_000;

interface Member {
  participantId: string;
  name: string;
  email: string;
  isSimulated: boolean;
  invitationId: string;
  response: 'yes' | 'no' | null;
}

/** The links in DEGE's emails; on Vercel without APP_ORIGIN, the production domain. */
function appOrigin(): string {
  const configured = process.env.APP_ORIGIN?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercel ? `https://${vercel}` : 'http://localhost:3000';
}

/** Brevo with a 10 s limit: a cold function's first call can take longer than U7's 2.5 s. */
function demoEmailSender(): EmailSender {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) return notificationsConfig().email;
  return new BrevoEmailSender({
    apiKey,
    sender: { email: from, name: process.env.EMAIL_FROM_NAME?.trim() || 'DEGE' },
    timeoutMs: 10_000,
  });
}

function whenText(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Europe/Madrid',
  }).format(date);
}

async function members(ticketId: string): Promise<Member[]> {
  const rows = await withDb(() =>
    prisma.invitation.findMany({
      where: { ticketId },
      include: { participant: true },
      orderBy: { createdAt: 'asc' },
    }),
  );
  return rows.map((r) => ({
    participantId: r.participantId,
    name: r.participant.name,
    email: r.participant.email,
    isSimulated: r.participant.isSimulated,
    invitationId: r.invitationId,
    response: (r.removedAt ? 'no' : r.response) as Member['response'],
  }));
}

async function meetingDetails(ticketId: string) {
  const ticket = await withDb(() =>
    prisma.meetingTicket.findUniqueOrThrow({
      where: { ticketId },
      include: { venue: true, group: true },
    }),
  );
  const venue = ticket.venue!;
  return {
    slot: ticket.group.sharedSlot,
    startsAt: ticket.group.slotDateTime,
    when: whenText(ticket.group.slotDateTime),
    venueName: venue.name,
    address: venue.address,
    mapUrl:
      venue.mapUrl ??
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${venue.name}, ${venue.address}`)}`,
    pricePerPerson: venue.pricePerPerson,
  };
}

/** Everyone who has not said no in an earlier round (this round's "no" still gets the email). */
function stillIn(all: Member[], data: RunData): Member[] {
  const declined = new Set<string>();
  for (let r = 0; r < data.round; r += 1) {
    for (const [id, a] of Object.entries(data.answers[String(r)] ?? {}))
      if (a === 'no') declined.add(id);
  }
  return all.filter((m) => !declined.has(m.participantId));
}

/** DEGE emails everyone still in: a real email to the real person, the inbox log for the rest. */
async function sendRound(run: Run, kind: EmailKind, all: Member[], left: string[]): Promise<void> {
  const data = run.data;
  const meeting = await meetingDetails(data.ticketId!);
  const recipients = stillIn(all, data);
  const going = recipients.map((m) => m.name);
  const secret = runtimeConfig().sessionSecret;
  const sender = rehearsal() ? null : demoEmailSender();
  for (const m of recipients) {
    const link = (answer: 'yes' | 'no') =>
      `${appOrigin()}/a/${signAnswer(
        {
          runId: run.runId,
          invitationId: m.invitationId,
          participantId: m.participantId,
          answer,
          round: data.round,
        },
        secret,
      )}`;
    const input = {
      kind,
      to: { email: m.email, name: m.name },
      meeting,
      going,
      left,
      links: rehearsal() || kind === 'final' ? undefined : { yes: link('yes'), no: link('no') },
    };
    if (m.isSimulated) continue;
    // A new question: the person's earlier answer on the site no longer stands, so the site
    // shows the invitation open again (Accept / Decline) next to DEGE's update.
    if (kind === 'update') {
      await withDb(() =>
        prisma.invitation.update({
          where: { invitationId: m.invitationId },
          data: { response: null, respondedAt: null },
        }),
      );
    }
    data.personEmail = { round: data.round, invitationId: m.invitationId, text: emailText(input) };
    data.roundSentAt = Date.now();
    if (!sender) {
      data.personEmail.final = kind === 'final';
      if (kind === 'invite' && data.office) data.consentV1 = true;
      if (
        data.consentV1 &&
        data.office &&
        data.city === 'Madrid' &&
        kind !== 'final' &&
        m.participantId === data.personId &&
        m.email === 'alex@example.test' &&
        recipients.every((r) => r === m || r.isSimulated)
      ) {
        const proposal = coffeeProposal(meeting, going);
        if (proposal) {
          data.personEmail.proposal = proposal;
          data.personEmail.version = crypto.randomUUID();
        }
      }
      data.personEmail.text = [
        data.office
          ? tableName + ' · Coffee and seed fundraising · Simulation only'
          : 'Simulated founder dinner · No external booking',
        data.office
          ? emailText(input).replace(
              /^Hi Alex,.*$/m,
              kind === 'invite'
                ? `Hi Alex, I found a group of ${going.length} for coffee at Shakers to discuss your first seed round. Can you join?`
                : kind === 'update'
                  ? `Hi Alex, ${left.join(' and ')} can’t make it. Would you still like to join the remaining ${going.length}?`
                  : `Hi Alex, all ${going.length} guests confirmed for coffee at Shakers.`,
            )
          : emailText(input),
        ...tableIntroductions(going),
      ].join('\n');
      await addEvent(run.runId, {
        actor: 'dege',
        kind: 'email',
        title: 'Simulated inbox: ' + demoEmail(input).subject,
        body: data.personEmail.text,
      });
      continue;
    }
    try {
      await sender.send(demoEmail(input), { timeoutMs: 10_000 });
      await addEvent(run.runId, {
        actor: 'email',
        kind: 'email',
        title: `DEGE emailed ${m.name} (real inbox): ${demoEmail(input).subject}`,
        body: emailText(input),
      });
    } catch (error) {
      log.error('demo.email_failed', { detail: { error } });
      await addEvent(run.runId, {
        actor: 'system',
        kind: 'error',
        title: `The email to ${m.name} could not be sent (${
          error instanceof Error ? error.message.slice(0, 160) : 'unknown error'
        }); their agent can still answer on the site`,
        body: emailText(input),
      });
    }
  }
  const sims = recipients.filter((m) => m.isSimulated).map((m) => m.name);
  if (sims.length && (!run.data.organizer || kind === 'final')) {
    await addEvent(run.runId, {
      actor: 'email',
      kind: 'email',
      title: `DEGE emailed ${sims.join(', ')} (their agents' inboxes)`,
      body: emailText({ kind, to: { email: '', name: sims[0]! }, meeting, going, left }),
    });
  }
}

function assignRoles(all: Member[]): RunData['roles'] {
  const sims = all.filter((m) => m.isSimulated);
  if (rehearsal())
    sims.sort(
      (a, b) =>
        FOUNDER_TABLE.findIndex((p) => p.name === a.name) -
        FOUNDER_TABLE.findIndex((p) => p.name === b.name),
    );
  const roles: RunData['roles'] = {};
  // Two can leave only if at least 3 stay, the minimum for a meeting.
  const leavers = Math.max(0, Math.min(2, all.length - 3));
  sims.forEach((m, i) => {
    roles[m.participantId] =
      i === 0 && leavers >= 1 ? 'decliner' : i === 1 && leavers >= 2 ? 'follower' : 'keen';
  });
  return roles;
}

// ---------------------------------------------------------------------------------------------

/**
 * Whose demo this is: the person whose agent joined first (any email), else whoever started a
 * profile on the website since the reset (the reset empties or removes everyone else), else the
 * configured demo person.
 */
async function runPerson(run: Run) {
  if (rehearsal()) {
    const person = demoPerson();
    return person
      ? withDb(() => prisma.participant.findUnique({ where: { email: person.email } }))
      : null;
  }
  if (run.data.joinerEmail) {
    const email = run.data.joinerEmail;
    return withDb(() => prisma.participant.findUnique({ where: { email } }));
  }
  const started = await withDb(() =>
    prisma.participant.findFirst({
      where: {
        isSimulated: false,
        OR: [
          { interestsGoals: { not: null } },
          { city: { not: null } },
          { helpWith: { not: null } },
        ],
      },
      orderBy: { createdAt: 'desc' },
    }),
  );
  if (started) return started;
  const person = demoPerson();
  return person
    ? withDb(() => prisma.participant.findUnique({ where: { email: person.email } }))
    : null;
}

async function stepAwaitProfile(run: Run): Promise<Step> {
  const row = await runPerson(run);
  if (!row) return 'await_profile';
  if (row.profileStatus !== 'complete' || !row.city || row.city === 'Other') {
    if (rehearsal()) return 'await_profile';
    // The agent shared something (it signed in and chatted) but stopped short, likely to ask the
    // person: DEGE estimates the rest instead, after a short grace for the agent to finish.
    if (!(row.interestsGoals || row.city || row.helpWith)) return 'await_profile';
    run.data.partialSince ??= Date.now();
    if (Date.now() - run.data.partialSince < PARTIAL_GRACE_MS) return 'await_profile';
    const estimated = await completeWithEstimates(row.participantId);
    await addEvent(run.runId, {
      actor: 'dege',
      kind: 'profile',
      title: `DEGE estimated the rest of ${row.name}'s profile (no need to ask ${row.name})`,
      body: `Estimated: ${estimated.join(', ')}`,
    });
    return stepAwaitProfile(run);
  }
  run.data.personId = row.participantId;
  run.data.city = row.city;
  await addEvent(run.runId, {
    actor: `agent:${row.name}`,
    kind: 'profile',
    title: `${row.name}'s agent filled in the profile`,
    body: [
      `City: ${row.city}`,
      `Interests: ${row.interestsGoals ?? '-'}`,
      `Can help with: ${row.helpWith ?? '-'}`,
      `Comfort: ${row.comfortLevel}/5 · Group: ${row.preferredGroupSize}`,
      `Free: ${row.freeSlots.map((slot) => slot.replace('_', ' ')).join(', ')}`,
      `Budget: ${row.budgetMax ?? '-'} EUR`,
    ].join('\n'),
  });
  const people = rehearsal() ? FOUNDER_TABLE : SIM_PEOPLE;
  // The city's other people (simulated): free at every slot, so they can join the person.
  await withDb(() =>
    prisma.participant.createMany({
      data: people.map((p) => ({
        name: p.name,
        email: `${p.name
          .toLowerCase()
          .normalize('NFD')
          .replace(/[^a-z]/g, '')}@sim.degeneration.test`,
        city: row.city!,
        interestsGoals: p.interestsGoals,
        helpWith: p.helpWith,
        comfortLevel: 4,
        preferredGroupSize: 'medium',
        freeSlots: SIM_SLOTS.map((slot) => slot.replace('-', '_') as PrismaSlot),
        budgetMax: 30,
        invitationChannel: 'app',
        profileSource: 'import',
        profileStatus: 'complete',
        isSimulated: true,
        datasetTag: 'demo',
      })),
      skipDuplicates: true,
    }),
  );
  await addEvent(run.runId, {
    actor: 'dege',
    kind: 'matching',
    title: `DEGE is grouping ${people.length + 1} people in ${row.city}`,
    body: people.map((p) => `${p.name}: ${p.interestsGoals}`).join('\n'),
  });
  return 'matching';
}

async function personTicket(personId: string) {
  return withDb(() =>
    prisma.meetingTicket.findFirst({
      where: { status: 'pending', group: { memberIds: { has: personId } } },
      include: { group: true },
      orderBy: { createdAt: 'desc' },
    }),
  );
}

async function stepMatching(run: Run): Promise<Step> {
  const personId = run.data.personId!;
  let ticket = await personTicket(personId);
  if (!ticket) {
    const result = await services().matching.runRound(
      run.data.city as City,
      rehearsal() ? 'auto' : 'manual',
    );
    if (!result) return 'matching'; // a round is already running: look again next tick
    ticket = await personTicket(personId);
  }
  if (!ticket) {
    await addEvent(run.runId, {
      actor: 'dege',
      kind: 'error',
      title: 'DEGE could not place the person in a group this round. Reset and try again.',
    });
    return 'failed';
  }
  const groups = await withDb(() =>
    prisma.matchGroup.findMany({ where: { roundId: ticket!.group.roundId ?? undefined } }),
  );
  const names = new Map(
    (
      await withDb(() =>
        prisma.participant.findMany({
          where: { participantId: { in: groups.flatMap((g) => g.memberIds) } },
          select: { participantId: true, name: true },
        }),
      )
    ).map((p) => [p.participantId, p.name]),
  );
  for (const g of groups) {
    await addEvent(run.runId, {
      actor: 'dege',
      kind: 'group',
      title: `Group formed: ${g.memberIds.map((id) => names.get(id) ?? '?').join(', ')}`,
      body: g.reason,
    });
  }
  run.data.ticketId = ticket.ticketId;
  return 'booking';
}

async function stepBooking(run: Run): Promise<Step> {
  const ticket = await withDb(() =>
    prisma.meetingTicket.findUniqueOrThrow({
      where: { ticketId: run.data.ticketId! },
      include: { group: true },
    }),
  );
  const venues = await withDb(() =>
    prisma.venue.findMany({
      where: { city: ticket.group.city, pricePerPerson: { lte: ticket.group.budgetCap } },
      orderBy: [{ pricePerPerson: 'desc' }, { name: 'asc' }],
    }),
  );
  const venue = run.data.office
    ? venues.find((v) => v.name === shakers.name)
    : venues.find((v) => v.name !== shakers.name);
  if (!venue) {
    await addEvent(run.runId, {
      actor: 'dege',
      kind: 'error',
      title: 'No place fits the group budget.',
    });
    return 'failed';
  }
  run.data.venueId = venue.venueId;
  if (run.data.organizer) return 'venue_reply';
  await addEvent(run.runId, {
    actor: 'dege',
    kind: 'venue',
    title: `DEGE → ${venue.name}'s agent: booking request`,
    body: run.data.office
      ? requestFor(ticket.group.memberIds.length, whenText(ticket.group.slotDateTime), false)
      : `Hello ${venue.name} team, could you host a table for ${ticket.group.memberIds.length} people on ${whenText(
          ticket.group.slotDateTime,
        )} for 2 hours? Budget up to ${ticket.group.budgetCap} EUR per person.`,
  });
  run.data.nextAt = Date.now() + VENUE_THINK_MS;
  return 'venue_reply';
}

async function awaitingEmail(run: Run, phase: 'initial' | 'final') {
  return (
    rehearsal() &&
    run.data.providerEmail &&
    !(await listEvents(run.runId)).some(
      (e) => e.actor === 'venue' && e.kind === 'provider_' + phase,
    )
  );
}

async function stepVenueReply(run: Run): Promise<Step> {
  if (await awaitingEmail(run, 'initial')) return 'venue_reply';
  const venue = await withDb(() =>
    prisma.venue.findUniqueOrThrow({ where: { venueId: run.data.venueId! } }),
  );
  await addEvent(run.runId, {
    actor: 'venue',
    kind: 'venue',
    title: `${venue.name}'s agent → DEGE: confirmed`,
    body: `Confirmed. We will welcome the group and keep a table for you. ${
      venue.pricePerPerson === 0 ? 'Entry is free.' : `${venue.pricePerPerson} EUR per person.`
    }`,
  });
  const result = await services().tickets.approveMeeting(run.data.ticketId!, venue.venueId);
  if (result.status !== 'approved') {
    await addEvent(run.runId, {
      actor: 'dege',
      kind: 'error',
      title: `Booking failed: ${result.status}`,
    });
    return 'failed';
  }
  const all = await members(run.data.ticketId!);
  run.data.roles = assignRoles(all);
  run.data.round = 0;
  run.data.answers = { '0': {} };
  run.data.personDeadline = Date.now() + personWaitMs();
  await addEvent(run.runId, {
    actor: 'dege',
    kind: 'booked',
    title: run.data.office
      ? 'Simulated room held at Shakers'
      : `Booked ${venue.name}. No approver needed.`,
  });
  await sendRound(run, 'invite', all, []);
  return 'deciding';
}

async function stepDeciding(run: Run): Promise<Step> {
  const data = run.data;
  const key = String(data.round);
  const answers = (data.answers[key] ??= {});
  const all = await members(data.ticketId!);
  const current = stillIn(all, data);
  const person = current.find((m) => m.participantId === data.personId);
  const nameOf = (id: string) => all.find((m) => m.participantId === id)?.name ?? '?';

  // The simulated agents still to answer this round, one per tick so the timeline reads well.
  const next = current.find((m) => m.isSimulated && !answers[m.participantId]);
  if (next) {
    const role: Role = data.roles[next.participantId] ?? 'keen';
    const declinerId = Object.keys(data.roles).find((id) => data.roles[id] === 'decliner') ?? null;
    // What the email said: who was still coming when DEGE sent it (this round's answers come later).
    const declinerGoing = declinerId ? current.some((m) => m.participantId === declinerId) : false;
    const meeting = await meetingDetails(data.ticketId!);
    const email = emailText({
      kind: data.round === 0 ? 'invite' : 'update',
      to: { email: '', name: next.name },
      meeting,
      going: current.map((m) => m.name),
      left: [],
    });
    const decision = await decide(process.env.LLM_MODE === 'fake' ? null : getLlm(), {
      name: next.name,
      persona: personaFor(role, next.name, declinerId ? nameOf(declinerId) : null),
      email,
      role,
      declinerGoing,
    });
    await services().tickets.respond(next.invitationId, next.participantId, decision.answer);
    answers[next.participantId] = decision.answer;
    await addEvent(run.runId, {
      actor: `agent:${next.name}`,
      kind: decision.answer === 'yes' ? 'yes' : 'no',
      title: `${next.name}'s agent → DEGE: ${decision.answer === 'yes' ? "I'm in" : "can't go"}`,
      body: decision.reason + (decision.scripted ? ' (scripted)' : ''),
    });
    return 'deciding';
  }

  // The real person: their agent answers through the email link, MCP, or in the app.
  if (person && !answers[person.participantId]) {
    const inApp = await withDb(() =>
      prisma.invitation.findUnique({
        where: { invitationId: person.invitationId },
        select: { response: true, respondedAt: true },
      }),
    );
    if (
      !data.consentV1 &&
      inApp?.response &&
      inApp.respondedAt &&
      inApp.respondedAt.getTime() >= (data.roundSentAt ?? 0)
    ) {
      answers[person.participantId] = inApp.response;
      await addEvent(run.runId, {
        actor: `agent:${person.name}`,
        kind: inApp.response,
        title: `${person.name}'s agent → DEGE: ${inApp.response === 'yes' ? "I'm in" : "can't go"} (answered on the site)`,
      });
    }
  }
  if (person && !answers[person.participantId]) {
    if (rehearsal() || Date.now() < (data.personDeadline ?? 0)) {
      data.nextAt = Date.now() + 1_000;
      return 'deciding';
    }
    answers[person.participantId] = 'yes';
    await services()
      .tickets.respond(person.invitationId, person.participantId, 'yes')
      .catch((error: unknown) => log.warn('demo.keep_place_failed', { detail: { error } }));
    await addEvent(run.runId, {
      actor: 'system',
      kind: 'wait',
      title: `No answer from ${person.name}'s agent yet: DEGE keeps their place and carries on`,
    });
  }

  if (person && answers[person.participantId] === 'no') {
    await addEvent(run.runId, {
      actor: 'dege',
      kind: 'done',
      title: `${person.name} can't go. DEGE will look for another group next round.`,
    });
    return 'done';
  }

  const left = current.filter((m) => answers[m.participantId] === 'no');
  const ticket = await withDb(() =>
    prisma.meetingTicket.findUniqueOrThrow({ where: { ticketId: data.ticketId! } }),
  );
  if (ticket.status === 'cancelled') {
    await addEvent(run.runId, {
      actor: 'dege',
      kind: 'done',
      title: 'Fewer than 3 people are left, so DEGE cancelled the meeting and told everyone.',
    });
    return 'done';
  }
  if (left.length > 0) {
    data.round += 1;
    data.answers[String(data.round)] = {};
    data.personDeadline = Date.now() + personWaitMs();
    await addEvent(run.runId, {
      actor: 'dege',
      kind: 'update',
      title: `${left.map((m) => m.name).join(' and ')} cancelled. DEGE asks everyone else again.`,
    });
    await sendRound(
      run,
      'update',
      all,
      left.map((m) => m.name),
    );
    return 'deciding';
  }
  return 'confirmed';
}

async function stepConfirmed(run: Run): Promise<Step> {
  if (run.data.finalRequested && (await awaitingEmail(run, 'final'))) return 'confirmed';
  const all = await members(run.data.ticketId!);
  const going = stillIn(all, run.data);
  const venue = await withDb(() =>
    prisma.venue.findUniqueOrThrow({ where: { venueId: run.data.venueId! } }),
  );
  if (!run.data.finalRequested) {
    await addEvent(run.runId, {
      actor: 'dege',
      kind: 'venue',
      title: `DEGE → ${venue.name}'s agent: final headcount ${going.length}`,
      body: run.data.office
        ? requestFor(going.length, '', true)
        : `Final headcount: ${going.length} people. Thank you!`,
    });
    run.data.finalRequested = true;
    if (rehearsal() && run.data.providerEmail) return 'confirmed';
  }
  await addEvent(run.runId, {
    actor: 'dege',
    kind: 'confirmed',
    title: `Everyone left is in: ${going.map((m) => m.name).join(', ')}`,
  });
  if (rehearsal())
    await addEvent(run.runId, {
      actor: 'venue',
      kind: 'venue',
      title: venue.name + ' → DEGE: final table confirmed',
      body: 'Table updated for ' + going.length + ' guests.',
    });
  await sendRound(run, 'final', all, []);
  return rehearsal() ? 'done' : 'meeting';
}

async function stepMeeting(run: Run): Promise<Step> {
  const all = await members(run.data.ticketId!);
  const going = stillIn(all, run.data);
  const meeting = await meetingDetails(run.data.ticketId!);
  await addEvent(run.runId, {
    actor: 'system',
    kind: 'meeting',
    title: `⏩ ${meeting.when}: the meeting happened at ${meeting.venueName}`,
    body: `${going.map((m) => m.name).join(', ')} met for 2 hours. The person sent one message to their agent; the agents did the rest.`,
  });
  return 'done';
}

const STEPS: Partial<Record<Step, (run: Run) => Promise<Step>>> = {
  await_profile: stepAwaitProfile,
  matching: stepMatching,
  booking: stepBooking,
  venue_reply: stepVenueReply,
  deciding: stepDeciding,
  confirmed: stepConfirmed,
  meeting: stepMeeting,
};

/** Does the next step of the latest run, if it is due and no other tick holds it. */
export async function tick(): Promise<Run | null> {
  return advance();
}

export async function advance(organizer?: Organizer, expectedRunId?: string): Promise<Run | null> {
  const run = await latestRun();
  if (!run) return null;
  if (Boolean(run.data.organizer) !== Boolean(organizer) || run.data.organizer?.hold) return run;
  if (organizer && (!rehearsal() || run.runId !== expectedRunId)) return run;
  const work = STEPS[run.step];
  const now = Date.now();
  if (!work || (run.data.nextAt && now < run.data.nextAt)) return run;
  if (!(await claimRun(run, now))) return run;
  // Answers that arrived through links meanwhile are in the row we claimed.
  let step: Step = run.step;
  try {
    run.data.nextAt = undefined;
    if (organizer && ['venue_reply', 'deciding', 'confirmed'].includes(run.step)) {
      step = await organize(run, organizer, async (kind, left) =>
        sendRound(run, kind, await members(run.data.ticketId!), left),
      );
    } else {
      step = await work(run);
    }
    if (step !== run.step && run.data.nextAt === undefined)
      run.data.nextAt = Date.now() + STEP_PAUSE_MS;
    if (step === 'deciding' && run.step === 'deciding' && run.data.nextAt === undefined) {
      run.data.nextAt = Date.now() + STEP_PAUSE_MS;
    }
  } catch (error) {
    if (run.data.organizer) run.data.organizer.hold = 'Check organizer logs before continuing';
    log.error('demo.step_failed', { detail: { step: run.step, error } });
    await addEvent(run.runId, {
      actor: 'system',
      kind: 'error',
      title: run.data.organizer
        ? 'Organizer paused'
        : `Step "${run.step}" failed; it will be tried again`,
      body: run.data.organizer?.hold ?? (error instanceof Error ? error.message : String(error)),
    });
    run.data.nextAt = Date.now() + STEP_PAUSE_MS;
  }
  // Re-read answers recorded by links during this tick, so they are not overwritten.
  const fresh = organizer ? null : await latestRun();
  if (fresh && fresh.runId === run.runId) {
    for (const [round, byPerson] of Object.entries(fresh.data.answers ?? {})) {
      run.data.answers[round] = { ...byPerson, ...(run.data.answers[round] ?? {}) };
    }
    run.data.joinerEmail ??= fresh.data.joinerEmail;
  }
  await saveRun(run.runId, step, run.data);
  return { ...run, step };
}
