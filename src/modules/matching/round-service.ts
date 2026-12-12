/**
 * U3 round service (FR6.1-FR6.8): one round for one city.
 * Claims the city's lock, re-pools groups whose ticket never came (C3 recovery), groups the
 * complete, available people (Claude or the rules), applies the 2-retries-then-+1 fallback,
 * saves everything in one transaction with the coverage report, then publishes `group.formed`.
 */
import type { EventContext } from '@/contracts/events';
import { DEMO_CITIES, type City, type IdentityPort, type Participant } from '@/contracts/identity';
import type { VenueLookup } from '@/contracts/venues';
import { publish } from '@/lib/events';
import { log } from '@/lib/log';
import { type RunInBackground, runInline } from '@/lib/background';
import { joinBlocker, meetingPhase } from '@/lib/meeting-time';
import type { ClaudeGrouper } from './claude-grouper';
import type { MatchingConfig } from './config';
import { budgetCap, checkGroup, hasUsableVenue, sharedSlots } from './filters';
import { priorityOrder, repeatPairs, summarizeHistory, withHistory } from './history';
import { earliestSlot, nextSlotDateTime } from './slot-time';
import type { MatchingStore, PlusOne } from './store';
import type {
  Candidate,
  CoverageReport,
  CoverageRow,
  GroupingContext,
  NewGroup,
  NotPlaced,
  NotPlacedReason,
  PoolEntry,
  ProposedGroup,
  RoundTrigger,
  StoredGroup,
} from './types';

/** The highest budget a profile can hold (entities.md budgetMax 0-1000): "every venue". */
const MAX_BUDGET = 1_000;

export interface RoundServiceDeps {
  store: MatchingStore;
  identity: Pick<IdentityPort, 'listEligible'>;
  venues: Pick<VenueLookup, 'usableVenues'>;
  grouper: Pick<ClaudeGrouper, 'group'>;
  config: MatchingConfig;
  /** Business clock (slot dates, round timestamps). */
  now?: () => Date;
  /** Wall clock for the time budget (epoch ms). */
  clock?: () => number;
  /** Where a requested rerun runs (after the response in production; inline by default). */
  runInBackground?: RunInBackground;
}

export interface RoundResult {
  roundId: string;
  groups: StoredGroup[];
  report: CoverageReport;
}

/** When grouping must be done: the round budget minus a 1/6 reserve for saving (AC4.2.6). */
export function roundDeadline(
  startMs: number,
  config: Pick<MatchingConfig, 'roundBudgetMs'>,
): number {
  return startMs + config.roundBudgetMs - Math.round(config.roundBudgetMs / 6);
}

/**
 * Meetings plan step 6 (FR6.6 as changed): a person can join a new group only while they are in
 * fewer than 3 upcoming meetings, at a time that does not overlap any of them. Keeps the free
 * slots whose next date passes that check; null when none does.
 */
export function availableCandidate(
  participant: Participant,
  city: City,
  busy: readonly string[],
  now: Date,
): Candidate | null {
  const candidate = toCandidate(participant, city);
  if (!candidate || busy.length === 0) return candidate;
  const freeSlots = candidate.freeSlots.filter(
    (slot) => joinBlocker(busy, nextSlotDateTime(slot, now), now) === null,
  );
  return freeSlots.length > 0 ? { ...candidate, freeSlots } : null;
}

export function toCandidate(participant: Participant, city: City): Candidate | null {
  if (participant.budgetMax === null || participant.freeSlots.length === 0) return null;
  return {
    participantId: participant.participantId,
    name: participant.name,
    city,
    interestsGoals: participant.interestsGoals,
    helpWith: participant.helpWith,
    comfortLevel: participant.comfortLevel,
    preferredGroupSize: participant.preferredGroupSize,
    freeSlots: participant.freeSlots,
    budgetMax: participant.budgetMax,
  };
}

/** Why a person stayed out this round (FR6.8). */
export function explainNotPlaced(
  person: Candidate,
  candidates: readonly Candidate[],
  ctx: GroupingContext,
): NotPlacedReason {
  if (!hasUsableVenue(person.budgetMax, ctx.cheapestVenuePrice)) return 'no_venue';
  const sharing = candidates.filter(
    (c) =>
      c.participantId !== person.participantId &&
      hasUsableVenue(c.budgetMax, ctx.cheapestVenuePrice) &&
      c.freeSlots.some((slot) => person.freeSlots.includes(slot)),
  );
  return sharing.length + 1 < ctx.minGroup ? 'no_shared_slot' : 'not_grouped';
}

function words(text: string | null): Set<string> {
  return new Set((text ?? '').toLowerCase().match(/\p{L}{4,}/gu) ?? []);
}

/**
 * AC4.3.2: the best pending group for a +1 — under maxGroup, has the person free at its slot and
 * still has a usable venue once the cap includes them. Prefers keeping the cap, then shared
 * interest words, then the smaller group.
 */
export function bestPlusOneGroup(
  person: Candidate,
  pending: readonly StoredGroup[],
  interestsOf: (participantId: string) => string | null,
  ctx: GroupingContext,
): StoredGroup | null {
  const mine = words(person.interestsGoals);
  const scored = pending
    .filter((g) => g.memberIds.length < ctx.maxGroup)
    .filter((g) => person.freeSlots.includes(g.sharedSlot))
    .filter((g) => hasUsableVenue(Math.min(g.budgetCap, person.budgetMax), ctx.cheapestVenuePrice))
    .map((g) => {
      const theirs = new Set(g.memberIds.flatMap((id) => [...words(interestsOf(id))]));
      return {
        group: g,
        keepsCap: person.budgetMax >= g.budgetCap ? 1 : 0,
        overlap: [...mine].filter((w) => theirs.has(w)).length,
      };
    })
    .sort(
      (a, b) =>
        b.keepsCap - a.keepsCap ||
        b.overlap - a.overlap ||
        a.group.memberIds.length - b.group.memberIds.length,
    );
  return scored[0]?.group ?? null;
}

export class RoundService {
  private readonly now: () => Date;
  private readonly clock: () => number;

  constructor(private readonly deps: RoundServiceDeps) {
    this.now = deps.now ?? (() => new Date());
    this.clock = deps.clock ?? Date.now;
  }

  /**
   * FR6.1 "waiting", as changed by fairness plan step 7: complete people in the city who can still
   * take a new meeting (fewer than 3 upcoming, and a free time that overlaps none of them).
   */
  async available(city: City): Promise<Candidate[]> {
    return (await this.availability(city, this.now())).available;
  }

  /** The city's eligible people, every person's meeting times, and who can take one more. */
  private async availability(city: City, now: Date) {
    const [complete, live] = await Promise.all([
      this.deps.identity.listEligible(city),
      this.deps.store.liveGroups(now),
    ]);
    // Fairness plan step 8: people taking a break are left out of every new round.
    const eligible = complete.filter((p) => !p.pausedAt);
    const busy = new Map<string, string[]>();
    for (const group of live) {
      for (const id of group.memberIds) busy.set(id, [...(busy.get(id) ?? []), group.slotDateTime]);
    }
    const busyOf = (id: string) => busy.get(id) ?? [];
    const available = eligible
      .map((p) => availableCandidate(p, city, busyOf(p.participantId), now))
      .filter((c): c is Candidate => c !== null);
    return { complete, busyOf, available, onBreak: complete.length - eligible.length };
  }

  /** Runs one round; null when the city already has one running (AC4.1.2). */
  async runRound(
    city: City,
    trigger: RoundTrigger,
    ctx: EventContext = {},
  ): Promise<RoundResult | null> {
    const { store, config } = this.deps;
    const startedAt = this.now();
    const deadline = roundDeadline(this.clock(), config);
    const roundId = await store.startRound({
      city,
      trigger,
      now: startedAt,
      staleBefore: new Date(startedAt.getTime() - 2 * config.roundBudgetMs),
    });
    if (!roundId) {
      log.info('matching.round_skipped', { requestId: ctx.requestId, detail: { city, trigger } });
      return null;
    }
    log.info('matching.round_started', {
      requestId: ctx.requestId,
      detail: { city, trigger, roundId },
    });
    const started = this.clock();
    try {
      const result = await this.execute(roundId, city, deadline, ctx);
      await store.finishRound(roundId, this.now());
      log.info('matching.round_finished', {
        requestId: ctx.requestId,
        detail: {
          city,
          roundId,
          ms: this.clock() - started,
          groups: result.groups.length,
          eligible: result.report.eligible,
          placed: result.report.placed,
          usedFallback: result.report.usedFallback,
          batches: result.report.batches,
          fallbackBatches: result.report.fallbackBatches,
          repeatPairs: result.report.repeatPairs,
        },
      });
      await this.rerunIfRequested(roundId, city, ctx);
      return result;
    } catch (error) {
      log.error('matching.round_failed', {
        requestId: ctx.requestId,
        detail: { city, roundId, error },
      });
      await store.failRound(roundId, this.now()).catch((failError: unknown) => {
        log.error('matching.round_fail_not_recorded', {
          requestId: ctx.requestId,
          detail: { city, roundId, error: failError },
        });
      });
      throw error;
    }
  }

  /** A trigger skipped while this round ran asked for one more round (no one left waiting). */
  private async rerunIfRequested(roundId: string, city: City, ctx: EventContext): Promise<void> {
    const requested = await this.deps.store.rerunRequested(roundId).catch((error: unknown) => {
      log.warn('matching.rerun_check_failed', {
        requestId: ctx.requestId,
        detail: { roundId, error },
      });
      return false;
    });
    if (!requested) return;
    log.info('matching.round_rerun', {
      requestId: ctx.requestId,
      detail: { city, after: roundId },
    });
    await (this.deps.runInBackground ?? runInline)('matching.rerun', () =>
      this.runRound(city, 'auto', ctx),
    );
  }

  private async execute(
    roundId: string,
    city: City,
    deadline: number,
    ctx: EventContext,
  ): Promise<RoundResult> {
    const { store, config } = this.deps;

    const recovered = await store.cancelGroupsWithoutTicket(city);
    if (recovered.length > 0) {
      await store.returnToPool(recovered, city);
      log.warn('matching.groups_recovered', {
        requestId: ctx.requestId,
        detail: { city, people: recovered.length },
      });
    }

    // Step 6: people already in groups take part too, limited to times that fit their meetings.
    const now = this.now();
    const { complete, busyOf, available } = await this.availability(city, now);
    // Fairness plan steps 1-2: fewest meetings first (then longest waiting), and who already met.
    // Pending groups are read now too: a +1 into one must see who met its members (step 6).
    // A +1 only joins a meeting that has not started yet.
    const pending = (await store.listPendingGroups(city))
      .filter((g) => meetingPhase(g.slotDateTime, now) === 'upcoming')
      .map((g) => ({ ...g, memberIds: [...g.memberIds] }));
    const asked = new Set([
      ...available.map((c) => c.participantId),
      ...pending.flatMap((g) => g.memberIds),
    ]);
    const history = summarizeHistory(await store.meetingHistory([...asked]));
    const joined = new Map(complete.map((p) => [p.participantId, p.createdAt.toISOString()]));
    const candidates = priorityOrder(withHistory(available, history, (id) => joined.get(id) ?? ''));
    const venues = await this.deps.venues.usableVenues({ city, budgetCap: MAX_BUDGET });
    const groupingCtx: GroupingContext = {
      minGroup: config.minGroup,
      maxGroup: config.maxGroup,
      cheapestVenuePrice:
        venues.length > 0 ? Math.min(...venues.map((v) => v.pricePerPerson)) : null,
      metBefore: history.metBefore,
    };

    const grouping = await this.deps.grouper.group({
      city,
      candidates,
      ctx: groupingCtx,
      deadline,
      requestId: ctx.requestId,
    });
    const byId = new Map(candidates.map((c) => [c.participantId, c]));
    const placed = new Set<string>();
    const newGroups = this.safeGroups(grouping.groups, byId, groupingCtx, ctx).map(
      (group): NewGroup => {
        const members = group.memberIds.map((id) => byId.get(id)!);
        for (const id of group.memberIds) placed.add(id);
        const { slot, slotDateTime } = earliestSlot(sharedSlots(members), now);
        return {
          city,
          memberIds: group.memberIds,
          sharedSlot: slot,
          slotDateTime,
          budgetCap: budgetCap(members),
          reason: group.reason,
          roundId,
        };
      },
    );

    // FR6.4: misses are counted; after `retryRounds` misses a person joins a pending group (+1).
    const pool = new Map((await store.listPool(city)).map((e) => [e.participantId, e]));
    const interests = new Map(complete.map((p) => [p.participantId, p.interestsGoals]));
    const plusOnes: PlusOne[] = [];
    const missed: PoolEntry[] = [];
    const notPlaced: NotPlaced[] = [];

    for (const person of candidates.filter((c) => !placed.has(c.participantId))) {
      // Fairness plan step 7: someone with fewer than 3 meetings is waiting too (missed rounds,
      // then a +1), but only into a group they are not in, at a time that fits their meetings.
      const roundsMissed = (pool.get(person.participantId)?.roundsMissed ?? 0) + 1;
      const cause = explainNotPlaced(person, candidates, groupingCtx);
      const entry = { participantId: person.participantId, city, roundsMissed };
      if (roundsMissed <= config.retryRounds) {
        missed.push({ ...entry, status: 'waiting' });
        notPlaced.push({ ...this.who(person), reason: cause, status: 'waiting' });
        continue;
      }
      const target = bestPlusOneGroup(
        person,
        pending.filter(
          (g) =>
            !g.memberIds.includes(person.participantId) &&
            joinBlocker(busyOf(person.participantId), g.slotDateTime, now) === null,
        ),
        (id) => interests.get(id) ?? null,
        groupingCtx,
      );
      if (target) {
        target.memberIds.push(person.participantId);
        target.budgetCap = Math.min(target.budgetCap, person.budgetMax);
        plusOnes.push({
          groupId: target.groupId,
          participantId: person.participantId,
          budgetCap: target.budgetCap,
          // U4 may approve the group before this round commits: then the person is not placed.
          ifClosed: {
            missed: { ...entry, status: 'not_this_round' },
            notPlaced: { ...this.who(person), reason: 'no_group_fits', status: 'not_this_round' },
          },
        });
        placed.add(person.participantId);
        continue;
      }
      missed.push({ ...entry, status: 'not_this_round' });
      notPlaced.push({
        ...this.who(person),
        reason: cause === 'no_venue' ? 'no_venue' : 'no_group_fits',
        status: 'not_this_round',
      });
    }

    const report: CoverageReport = {
      eligible: candidates.length,
      placed: placed.size,
      notPlaced,
      usedFallback: grouping.usedFallback,
      batches: grouping.batches,
      fallbackBatches: grouping.fallbackBatches,
      // Fairness plan step 6: new groups, plus what each +1 added to the group it joined.
      repeatPairs:
        repeatPairs(
          newGroups.map((g) => g.memberIds),
          history.metBefore,
        ) + this.plusOneRepeats(pending, plusOnes, history.metBefore),
    };
    const { groups, report: saved } = await store.commitRound({
      roundId,
      city,
      newGroups,
      plusOnes,
      placedIds: [...placed],
      missed,
      report,
    });

    // C3: published after the commit, so subscribers (U4 tickets) read saved groups.
    for (const group of groups) {
      await publish(
        'group.formed',
        {
          groupId: group.groupId,
          city: group.city,
          memberIds: group.memberIds,
          sharedSlot: group.sharedSlot,
          slotDateTime: group.slotDateTime,
          budgetCap: group.budgetCap,
          reason: group.reason,
        },
        ctx,
      );
    }
    return { roundId, groups, report: saved };
  }

  /** Last line of FR6.7: a group that is unknown, repeated or breaks a filter is never saved. */
  private safeGroups(
    groups: readonly ProposedGroup[],
    byId: ReadonlyMap<string, Candidate>,
    groupingCtx: GroupingContext,
    ctx: EventContext,
  ): ProposedGroup[] {
    const used = new Set<string>();
    return groups.filter((group) => {
      const members = group.memberIds.map((id) => byId.get(id));
      const known = members.every((m): m is Candidate => m !== undefined);
      const fresh = group.memberIds.every((id) => !used.has(id));
      const breach = known ? checkGroup(members, groupingCtx) : 'unknown';
      if (!fresh || breach) {
        log.error('matching.group_rejected', {
          requestId: ctx.requestId,
          detail: { breach: breach ?? 'repeated_member', size: group.memberIds.length },
        });
        return false;
      }
      for (const id of group.memberIds) used.add(id);
      return true;
    });
  }

  /** Repeated pairs the +1s added: each joined group now, minus the members it had before. */
  private plusOneRepeats(
    pending: readonly StoredGroup[],
    plusOnes: readonly PlusOne[],
    metBefore: ReadonlySet<string>,
  ): number {
    const joiners = new Set(plusOnes.map((p) => p.participantId));
    return pending
      .filter((g) => g.memberIds.some((id) => joiners.has(id)))
      .reduce((n, g) => {
        const before = g.memberIds.filter((id) => !joiners.has(id));
        return n + repeatPairs([g.memberIds], metBefore) - repeatPairs([before], metBefore);
      }, 0);
  }

  private who(person: Candidate) {
    return { participantId: person.participantId, name: person.name };
  }

  /** C8 /api/matching/coverage: one row per demo city (AC4.4.1). */
  async coverage(): Promise<CoverageRow[]> {
    const { store } = this.deps;
    return Promise.all(
      DEMO_CITIES.map(async (city): Promise<CoverageRow> => {
        const [{ available: waiting, onBreak }, latest, finished] = await Promise.all([
          this.availability(city, this.now()),
          store.latestRound(city),
          store.latestRound(city, 'finished'),
        ]);
        const report = finished?.report ?? null;
        return {
          city,
          waiting: waiting.length,
          onBreak,
          eligible: report?.eligible ?? 0,
          placed: report?.placed ?? 0,
          notPlaced: report?.notPlaced ?? [],
          running: latest?.status === 'running',
          lastRound: latest
            ? {
                roundId: latest.roundId,
                trigger: latest.trigger,
                status: latest.status,
                finishedAt: latest.finishedAt,
                usedFallback: latest.report?.usedFallback ?? false,
                batches: latest.report?.batches ?? 0,
                fallbackBatches: latest.report?.fallbackBatches ?? 0,
              }
            : null,
        };
      }),
    );
  }
}
