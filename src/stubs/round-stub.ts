/**
 * SKELETON STUB (W3 step 2) — replaced by U3 Matching. A naive single-city round:
 * the participant plus the first simulated people in the same city sharing a slot, 3-5 people.
 */
import type { PrismaClient } from '@prisma/client';
import type { EventContext, EventMap } from '@/contracts/events';
import {
  SLOTS,
  type City,
  type IdentityPort,
  type Participant,
  type Slot,
} from '@/contracts/identity';
import { withDb } from '@/lib/db';
import { publish } from '@/lib/events';
import { log } from '@/lib/log';
import { slotToRow, toParticipant } from '@/modules/identity/repository';

export const MIN_GROUP = 3;
export const MAX_GROUP = 5;
export const SKELETON_REASON = 'Skeleton match';

export interface NewGroup {
  city: City;
  memberIds: string[];
  sharedSlot: Slot;
  slotDateTime: string;
  budgetCap: number;
  reason: string;
}

export interface RoundStubStore {
  isGrouped(participantId: string): Promise<boolean>;
  /** Simulated, complete, same city, not in any group; oldest first. */
  findSimulatedCandidates(city: City, excludeId: string): Promise<Participant[]>;
  createGroup(group: NewGroup): Promise<{ groupId: string }>;
}

const TIME_OF_DAY: Record<string, [number, number]> = {
  morning: [10, 0],
  afternoon: [16, 0],
  evening: [19, 30],
};
const TIME_ZONE = 'Europe/Madrid';

/** Wall-clock parts of an instant in Madrid. */
function madridParts(instant: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    weekday: weekdays.indexOf(get('weekday')),
  };
}

/** The UTC instant of a Madrid wall-clock time. */
function madridToUtc(year: number, month: number, day: number, hour: number, minute: number): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const seen = madridParts(new Date(guess));
  const offset = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute) - guess;
  return new Date(guess - offset);
}

/**
 * W3 slotDateTime: the next calendar day after `now` matching the slot (weekday -> next Tuesday,
 * weekend -> next Saturday) at 10:00 / 16:00 / 19:30 Madrid time, as ISO-8601 UTC.
 */
export function nextSlotDateTime(slot: Slot, now: Date): string {
  const [kind, part] = slot.split('-') as ['weekday' | 'weekend', string];
  const target = kind === 'weekday' ? 2 : 6;
  const today = madridParts(now);
  let ahead = (target - today.weekday + 7) % 7;
  if (ahead === 0) ahead = 7;
  const date = new Date(Date.UTC(today.year, today.month - 1, today.day + ahead));
  const [hour, minute] = TIME_OF_DAY[part]!;
  return madridToUtc(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    hour,
    minute,
  ).toISOString();
}

export interface RoundStubDeps {
  store: RoundStubStore;
  identity: Pick<IdentityPort, 'getParticipant'>;
  now?: () => Date;
}

export class RoundStub {
  private readonly now: () => Date;

  constructor(private readonly deps: RoundStubDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  /** Subscribed to `profile.completed`; idempotent by participantId. */
  async handleProfileCompleted(
    payload: EventMap['profile.completed'],
    ctx: EventContext = {},
  ): Promise<void> {
    const { store } = this.deps;
    if (await store.isGrouped(payload.participantId)) return;
    const me = await this.deps.identity.getParticipant(payload.participantId);
    const candidates = await store.findSimulatedCandidates(payload.city, me.participantId);

    for (const slot of SLOTS.filter((s) => me.freeSlots.includes(s))) {
      const sharing = candidates.filter((c) => c.freeSlots.includes(slot)).slice(0, MAX_GROUP - 1);
      if (sharing.length + 1 < MIN_GROUP) continue;
      const members = [me, ...sharing];
      const group: NewGroup = {
        city: payload.city,
        memberIds: members.map((m) => m.participantId),
        sharedSlot: slot,
        slotDateTime: nextSlotDateTime(slot, this.now()),
        budgetCap: Math.min(...members.map((m) => m.budgetMax ?? 0)),
        reason: SKELETON_REASON,
      };
      const { groupId } = await store.createGroup(group);
      log.info('round_stub.group_formed', {
        requestId: ctx.requestId,
        detail: { groupId, size: members.length },
      });
      await publish('group.formed', { groupId, ...group }, ctx);
      return;
    }
    log.info('round_stub.no_group', {
      requestId: ctx.requestId,
      participantId: me.participantId,
      detail: { candidates: candidates.length },
    });
  }
}

export class PrismaRoundStubStore implements RoundStubStore {
  constructor(private readonly db: PrismaClient) {}

  async isGrouped(participantId: string): Promise<boolean> {
    const group = await withDb(() =>
      this.db.matchGroup.findFirst({
        where: { memberIds: { has: participantId } },
        select: { groupId: true },
      }),
    );
    return group !== null;
  }

  async findSimulatedCandidates(city: City, excludeId: string): Promise<Participant[]> {
    const [rows, groups] = await withDb(() =>
      Promise.all([
        this.db.participant.findMany({
          where: {
            city,
            isSimulated: true,
            profileStatus: 'complete',
            NOT: { participantId: excludeId },
          },
          orderBy: { createdAt: 'asc' },
        }),
        this.db.matchGroup.findMany({ where: { city }, select: { memberIds: true } }),
      ]),
    );
    const grouped = new Set(groups.flatMap((g) => g.memberIds));
    return rows.filter((r) => !grouped.has(r.participantId)).map(toParticipant);
  }

  async createGroup(group: NewGroup): Promise<{ groupId: string }> {
    return withDb(() =>
      this.db.matchGroup.create({
        data: {
          ...group,
          sharedSlot: slotToRow(group.sharedSlot),
          slotDateTime: new Date(group.slotDateTime),
        },
        select: { groupId: true },
      }),
    );
  }
}
