/** Demo run and timeline in Postgres, so every serverless call sees the same story. */
import type { Prisma } from '@prisma/client';
import { prisma, withDb } from '@/lib/db';

export type Step =
  | 'await_profile'
  | 'matching'
  | 'booking'
  | 'venue_reply'
  | 'deciding'
  | 'confirmed'
  | 'meeting'
  | 'done'
  | 'failed';

export interface RunData {
  organizer?: import('../organizer/workflow').Session;
  office?: boolean;
  consentV1?: boolean;
  directMcp?: boolean;
  providerEmail?: boolean;
  finalRequested?: boolean;
  personId?: string;
  /** The email of whoever's agent joined this run first: the demo follows that person. */
  joinerEmail?: string;
  city?: string;
  ticketId?: string;
  venueId?: string;
  /** Email round: 0 is the invitation, then one per change. */
  round: number;
  roles: Record<string, 'decliner' | 'follower' | 'keen'>;
  /** answers[round][participantId] */
  answers: Record<string, Record<string, 'yes' | 'no'>>;
  /** When the real person's answer for the current round stops being awaited (ms). */
  personDeadline?: number;
  /** Not before this time (ms): the pause that lets the audience read the last event. */
  nextAt?: number;
  /** DEGE's latest email to the real person, for get_updates (MCP). */
  personEmail?: {
    round: number;
    invitationId: string;
    text: string;
    final?: boolean;
    proposal?: string;
    version?: string;
  };
  /** Since when the person's profile has been half-filled (ms). */
  partialSince?: number;
  /** When DEGE sent the current round's email (ms): app answers after it count for the round. */
  roundSentAt?: number;
  /** A tick is working on the run since this time (ms); others skip until it ends. */
  busySince?: number;
}

export interface Run {
  runId: string;
  step: Step;
  data: RunData;
  updatedAt: Date;
}

const toRun = (row: { runId: string; step: string; data: unknown; updatedAt: Date }): Run => ({
  runId: row.runId,
  step: row.step as Step,
  data: row.data as RunData,
  updatedAt: row.updatedAt,
});

export async function latestRun(): Promise<Run | null> {
  const row = await withDb(() => prisma.demoRun.findFirst({ orderBy: { startedAt: 'desc' } }));
  return row ? toRun(row) : null;
}

export async function createRun(step: Step, data: RunData): Promise<Run> {
  return toRun(
    await withDb(() =>
      prisma.demoRun.create({ data: { step, data: data as unknown as Prisma.InputJsonValue } }),
    ),
  );
}

/** Takes the run for one tick unless another tick holds it (stale holds expire after 70 s). */
export async function claimRun(run: Run, now: number): Promise<boolean> {
  if (run.data.busySince && now - run.data.busySince < 70_000) return false;
  const { count } = await withDb(() =>
    prisma.demoRun.updateMany({
      where: { runId: run.runId, updatedAt: run.updatedAt },
      data: { data: { ...run.data, busySince: now } as unknown as Prisma.InputJsonValue },
    }),
  );
  return count === 1;
}

export async function saveRun(runId: string, step: Step, data: RunData): Promise<void> {
  const { busySince: _released, ...rest } = data;
  // Claude may be in flight while an MCP answer arrives. Lock only for the final
  // merge, never across a provider call, so the two writes cannot lose an RSVP.
  if (rest.organizer) {
    await withDb(() =>
      prisma.$transaction(async (tx) => {
        const [row] = await tx.$queryRaw<
          Array<{ data: RunData }>
        >`SELECT data FROM demo_run WHERE run_id = ${runId} FOR UPDATE`;
        if (!row) throw Error('Organizer run no longer exists');
        for (const [round, byPerson] of Object.entries(row.data.answers)) {
          rest.answers[round] = { ...rest.answers[round], ...byPerson };
        }
        await tx.demoRun.update({
          where: { runId },
          data: { step, data: rest as unknown as Prisma.InputJsonValue },
        });
      }),
    );
    return;
  }
  await withDb(() =>
    prisma.demoRun.update({
      where: { runId },
      data: { step, data: rest as unknown as Prisma.InputJsonValue },
    }),
  );
}

/** Records an answer the real person gave through a link (outside the tick). */
export async function recordAnswer(
  runId: string,
  round: number,
  participantId: string,
  answer: 'yes' | 'no',
): Promise<void> {
  await withDb(
    () =>
      prisma.$executeRaw`UPDATE demo_run SET data = jsonb_set(
      jsonb_set(data, '{answers}', COALESCE(data->'answers', '{}'::jsonb), true),
      ARRAY['answers', ${String(round)}],
      COALESCE(data->'answers'->${String(round)}, '{}'::jsonb) || jsonb_build_object(${participantId}::text, ${answer}::text),
      true), updated_at = now() WHERE run_id = ${runId}`,
  );
}

/** The first agent to join a run picks its person; later joins do not take it over. */
export async function claimPerson(runId: string, email: string): Promise<void> {
  await withDb(
    () =>
      prisma.$executeRaw`UPDATE demo_run SET data = data || jsonb_build_object('joinerEmail', ${email}::text)
      WHERE run_id = ${runId} AND step = 'await_profile' AND NOT (data ? 'joinerEmail')`,
  );
}

export interface TimelineEvent {
  eventId: string;
  at: string;
  actor: string;
  kind: string;
  title: string;
  body: string | null;
}

export async function addEvent(
  runId: string,
  event: { actor: string; kind: string; title: string; body?: string },
): Promise<void> {
  await withDb(() => prisma.demoEvent.create({ data: { runId, ...event } }));
}

export async function listEvents(runId: string): Promise<TimelineEvent[]> {
  const rows = await withDb(() =>
    prisma.demoEvent.findMany({
      where: { runId, kind: { not: 'organizer_receipt' } },
      orderBy: { at: 'asc' },
    }),
  );
  return rows.map((r) => ({ ...r, at: r.at.toISOString() }));
}
