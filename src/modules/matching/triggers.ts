/**
 * U3 event handlers (C3). `profile.completed` pools the person and starts an automatic round once
 * the city has `roundThreshold` complete people who can take a meeting (FR6.1, fairness plan
 * step 7). U4's events keep group status
 * and the pool in step: released or cancelled people go back to the pool (FR6.6).
 * Every handler is idempotent by entity id; the bus logs a handler that throws (NFR10.6).
 */
import type { EventContext, EventMap } from '@/contracts/events';
import { subscribe } from '@/lib/events';
import { log } from '@/lib/log';
import { type RunInBackground, runInline } from '@/lib/background';
import type { MatchingConfig } from './config';
import type { RoundService } from './round-service';
import type { MatchingStore } from './store';

export interface MatchingTriggersDeps {
  store: MatchingStore;
  rounds: Pick<RoundService, 'available' | 'runRound'>;
  config: Pick<MatchingConfig, 'roundThreshold'>;
  /**
   * Where the automatic round runs. In production it runs after the response (a round can take
   * a minute; the profile-saving request must not wait for it). Inline by default.
   */
  runInBackground?: RunInBackground;
  /** Business clock: which meetings are over (default: the real time). */
  now?: () => Date;
}

export class MatchingTriggers {
  constructor(private readonly deps: MatchingTriggersDeps) {}

  private now(): Date {
    return this.deps.now?.() ?? new Date();
  }

  subscribeAll(): void {
    subscribe('profile.completed', (p, ctx) => this.onProfileCompleted(p, ctx));
    subscribe('member.released', (p, ctx) => this.onMemberReleased(p, ctx));
    subscribe('meeting.cancelled', (p, ctx) => this.onMeetingCancelled(p, ctx));
    subscribe('meeting.approved', (p, ctx) => this.onMeetingApproved(p, ctx));
    subscribe('member.rejoined', (p, ctx) => this.onMemberRejoined(p, ctx));
    subscribe('meeting.rescheduled', (p, ctx) => this.onMeetingRescheduled(p, ctx));
  }

  async onProfileCompleted(
    payload: EventMap['profile.completed'],
    ctx: EventContext = {},
  ): Promise<void> {
    const { store, rounds, config } = this.deps;
    const { participantId, city } = payload;
    // Fairness plan step 7: someone in a meeting is pooled again only while still available.
    const available = await rounds.available(city);
    const free = available.some((p) => p.participantId === participantId);
    if (!free && (await store.groupedIds(city, this.now())).has(participantId)) return;
    // Someone who moved city starts afresh in the new city's pool.
    const entry = await store.getPoolEntry(participantId);
    if (entry && entry.city !== city) await store.returnToPool([participantId], city);
    else await store.addToPool([participantId], city);
    const waiting = available.length;
    if (waiting < config.roundThreshold) {
      log.info('matching.below_threshold', {
        requestId: ctx.requestId,
        participantId,
        detail: { city, waiting, threshold: config.roundThreshold },
      });
      return;
    }
    await (this.deps.runInBackground ?? runInline)('matching.auto_round', async () => {
      if ((await rounds.runRound(city, 'auto', ctx)) !== null) return;
      // A round is running and has already read who is eligible: ask it to run once more. If it
      // ended in the meantime, nothing is running any more, so try again here.
      if (!(await store.requestRerun(city))) await rounds.runRound(city, 'auto', ctx);
    });
  }

  async onMemberReleased(
    payload: EventMap['member.released'],
    ctx: EventContext = {},
  ): Promise<void> {
    const { store } = this.deps;
    const group = await store.getGroup(payload.groupId);
    if (!group) {
      log.warn('matching.unknown_group', { requestId: ctx.requestId, detail: payload });
      return;
    }
    await store.removeMember(group.groupId, payload.participantId);
    if (!(await store.groupedIds(group.city, this.now())).has(payload.participantId)) {
      await store.returnToPool([payload.participantId], group.city);
    }
  }

  /** A no -> yes rejoin (meetings plan step 2): the person is a member again. */
  async onMemberRejoined(
    payload: EventMap['member.rejoined'],
    ctx: EventContext = {},
  ): Promise<void> {
    const { store } = this.deps;
    const group = await store.getGroup(payload.groupId);
    if (!group) {
      log.warn('matching.unknown_group', { requestId: ctx.requestId, detail: payload });
      return;
    }
    await store.addMember(group.groupId, payload.participantId);
  }

  /** The approver moved the meeting (meetings plan step 5): the group follows. */
  async onMeetingRescheduled(
    payload: EventMap['meeting.rescheduled'],
    ctx: EventContext = {},
  ): Promise<void> {
    const { store } = this.deps;
    if (!(await store.getGroup(payload.groupId))) {
      log.warn('matching.unknown_group', { requestId: ctx.requestId, detail: payload });
      return;
    }
    await store.reschedule(payload.groupId, payload.sharedSlot, payload.slotDateTime);
  }

  async onMeetingCancelled(
    payload: EventMap['meeting.cancelled'],
    ctx: EventContext = {},
  ): Promise<void> {
    const { store } = this.deps;
    const group = await store.getGroup(payload.groupId);
    if (!group) {
      log.warn('matching.unknown_group', { requestId: ctx.requestId, detail: payload });
      return;
    }
    await store.setGroupStatus(group.groupId, ['pending', 'approved'], 'cancelled');
    const grouped = await store.groupedIds(group.city, this.now());
    const back = payload.remainingMemberIds.filter((id) => !grouped.has(id));
    if (back.length > 0) await store.returnToPool(back, group.city);
  }

  async onMeetingApproved(
    payload: EventMap['meeting.approved'],
    ctx: EventContext = {},
  ): Promise<void> {
    const changed = await this.deps.store.setGroupStatus(payload.groupId, ['pending'], 'approved');
    if (!changed) {
      log.info('matching.approve_ignored', { requestId: ctx.requestId, detail: payload });
    }
  }
}
