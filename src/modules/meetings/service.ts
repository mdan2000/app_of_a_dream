import type { EventContext, EventMap } from '@/contracts/events';
import { SLOTS, type IdentityPort, type Slot } from '@/contracts/identity';
import type { NotificationsPort } from '@/contracts/notifications';
import type { Status, StatusProvider } from '@/contracts/status';
import type { Venue } from '@/contracts/venues';
import { NotFound, ValidationError } from '@/lib/errors';
import { publish } from '@/lib/events';
import { log } from '@/lib/log';
import { MEETING_DURATION_MIN, joinBlocker, meetingPhase } from '@/lib/meeting-time';
import { repeatPairs, summarizeHistory } from '@/modules/matching/history';
import { nextSlotDateTime } from '@/modules/matching/slot-time';
import type { MatchingStore } from '@/modules/matching/store';
import { invitationIcs, mapUrl } from './calendar';
import type {
  ApproveOutcome,
  ApproveResult,
  Attendance,
  CancelResult,
  ChangeResult,
  InvitationAnswer,
  InvitationView,
  MeetingScope,
  MeetingsStore,
  MyMeeting,
  MyMeetingState,
  ParticipantInvitation,
  RefusedReason,
  RemoveResult,
  RespondResult,
  StoredInvitation,
  StoredTicket,
  TicketView,
} from './types';

/** AC7.1.3: a meeting needs at least this many people still attending. */
export const MIN_ATTENDING = 3;
const NOTIFY_TIMEOUT_MS = 3_000;

/** The venue or time changed after the person's last answer (or before any answer). */
function changedSinceAnswer(i: { respondedAt: string | null; updatedAt: string | null }): boolean {
  return i.updatedAt !== null && (i.respondedAt === null || i.updatedAt > i.respondedAt);
}

function refused(reason: RefusedReason, response: InvitationAnswer | null): RespondResult {
  return { outcome: 'refused', reason, response, meetingCancelled: false };
}

/** What a cancelled meeting answers, whatever was asked. */
function whenCancelled(response: InvitationAnswer | null): RespondResult {
  return response === null
    ? { outcome: 'cancelled', response: null, meetingCancelled: true }
    : standing(response, true);
}

function countAttendance(invitations: ReadonlyArray<{ response: InvitationAnswer | null }>) {
  return {
    accepted: invitations.filter((i) => i.response === 'yes').length,
    declined: invitations.filter((i) => i.response === 'no').length,
    noAnswer: invitations.filter((i) => i.response === null).length,
  } satisfies Attendance;
}

/** Slots every one of these people has free, in the fixed SLOTS order. */
function sharedSlotsOf(people: ReadonlyArray<{ freeSlots: Slot[] }>): Slot[] {
  return SLOTS.filter((slot) => people.every((p) => p.freeSlots.includes(slot)));
}

function myMeetingState(view: InvitationView): MyMeetingState {
  if (view.cancelled) return 'cancelled';
  if (view.updated) return 'updated';
  return view.response === 'yes' ? 'going' : 'invited';
}

function standing(response: InvitationAnswer, cancelled: boolean): RespondResult {
  return response === 'no'
    ? { outcome: 'left', response, meetingCancelled: cancelled }
    : { outcome: cancelled ? 'cancelled' : 'recorded', response, meetingCancelled: cancelled };
}

export interface MeetingsDeps {
  store: MeetingsStore;
  identity: Pick<IdentityPort, 'getParticipant'>;
  /** C5. U7 lands later; until then a fake is wired in. */
  notifications: NotificationsPort;
  /** How long approve waits for one email/agent copy before moving on (default 3 s). */
  notifyTimeoutMs?: number;
  /** Business clock (meeting started / upcoming / past). */
  now?: () => Date;
  /** U3's meeting history, for the S7 "New faces" line (fairness plan step 6). */
  history?: Pick<MatchingStore, 'meetingHistory'>;
}

export class MeetingsService implements StatusProvider {
  private readonly now: () => Date;

  constructor(private readonly deps: MeetingsDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  /** Subscribed to `group.formed`; idempotent by groupId. */
  async handleGroupFormed(payload: EventMap['group.formed']): Promise<void> {
    await this.deps.store.createTicketIfAbsent(payload.groupId);
  }

  /** AC5.1.1: pending tickets, oldest first, each with the venues the group can use. */
  async listPending(): Promise<TicketView[]> {
    const tickets = await this.deps.store.listTickets('pending');
    return Promise.all(
      tickets.map(async (t) => ({
        ...this.baseView(t),
        venues: await this.deps.store.venuesFor(t.city, t.budgetCap),
        ...(await this.newFaces(t.memberIds)),
      })),
    );
  }

  /** Fairness plan step 6: pairs in the group that never met (a pending ticket is not a meeting). */
  private async newFaces(memberIds: string[]): Promise<Pick<TicketView, 'newFaces'>> {
    if (!this.deps.history) return {};
    const { metBefore } = summarizeHistory(await this.deps.history.meetingHistory(memberIds));
    const pairs = (memberIds.length * (memberIds.length - 1)) / 2;
    return { newFaces: { newPairs: pairs - repeatPairs([memberIds], metBefore), pairs } };
  }

  /** S7 polling list: meetings that are upcoming or happening now (AC7.1.4, plan step 3). */
  async listApproved(): Promise<TicketView[]> {
    const [upcoming, current] = await Promise.all([
      this.listMeetings('upcoming'),
      this.listMeetings('current'),
    ]);
    return [...current, ...upcoming];
  }

  /**
   * Meetings plan step 3: approved meetings by time (upcoming / started less than 2 h ago /
   * older), each with its venue and attendance with names. Past also lists cancelled meetings,
   * newest first; the others are soonest first.
   */
  async listMeetings(scope: MeetingScope): Promise<TicketView[]> {
    const { store } = this.deps;
    const now = this.now();
    const approved = await store.listTickets('approved');
    const chosen = approved.filter((t) => meetingPhase(t.slotDateTime, now) === scope);
    if (scope === 'past') chosen.push(...(await store.listTickets('cancelled')));
    chosen.sort((a, b) =>
      scope === 'past'
        ? b.slotDateTime.localeCompare(a.slotDateTime)
        : a.slotDateTime.localeCompare(b.slotDateTime),
    );
    return Promise.all(chosen.map((t) => this.meetingView(t, now)));
  }

  private async meetingView(t: StoredTicket, now: Date): Promise<TicketView> {
    const { store, identity } = this.deps;
    const phase = meetingPhase(t.slotDateTime, now);
    const changeable = t.status === 'approved' && phase === 'upcoming';
    const [venue, invitations] = await Promise.all([
      t.venueId ? store.findVenue(t.venueId) : null,
      store.invitationsForTicket(t.ticketId),
    ]);
    const people = await Promise.all(
      invitations.map((i) => identity.getParticipant(i.participantId)),
    );
    const attendees = invitations.map((i, k) => ({
      participantId: i.participantId,
      name: people[k]!.name,
      response: i.response,
      removed: i.removed,
    }));
    const staying = people.filter((_, k) => invitations[k]!.response !== 'no');
    return {
      ...this.baseView(t),
      phase,
      venueId: t.venueId ?? undefined,
      venueName: venue?.name,
      attendance: countAttendance(invitations),
      attendees,
      venues: changeable ? await store.venuesFor(t.city, t.budgetCap) : [],
      slots: changeable ? sharedSlotsOf(staying) : undefined,
    };
  }

  async attendance(ticketId: string): Promise<Attendance> {
    return countAttendance(await this.deps.store.invitationsForTicket(ticketId));
  }

  /** AC5.2.1-5.2.3: only a venue in the ticket's city at or under its cap; idempotent. */
  async approve(ticketId: string, venueId: string, ctx: EventContext = {}): Promise<ApproveResult> {
    return (await this.approveMeeting(ticketId, venueId, ctx)).status;
  }

  /**
   * approve() plus meetings plan step 6: a member who already has 3 upcoming meetings, or
   * another one overlapping this time, is taken out first (member.released, reason conflict)
   * and named to the approver. If fewer than 3 would be left the ticket is cancelled instead.
   */
  async approveMeeting(
    ticketId: string,
    venueId: string,
    ctx: EventContext = {},
  ): Promise<ApproveOutcome> {
    const { store } = this.deps;
    const ticket = await store.getTicket(ticketId);
    if (!ticket) throw new NotFound('Ticket not found');
    if (ticket.status === 'cancelled') return { status: 'closed', removed: [] };
    if (ticket.status !== 'pending') return { status: 'already_approved', removed: [] };
    // A meeting whose time has come can no longer be booked (nobody would be invited in time).
    if (meetingPhase(ticket.slotDateTime, this.now()) !== 'upcoming') {
      return { status: 'closed', removed: [] };
    }
    const venue = await store.findVenue(venueId);
    if (!venue || venue.city !== ticket.city || venue.pricePerPerson > ticket.budgetCap) {
      throw new ValidationError('venueId', 'Choose a venue in the ticket city within the budget');
    }
    const removed = await this.leaveOutOverLimit(ticket, ctx);
    if (removed.length > 0) {
      const now = (await store.getTicket(ticketId))!;
      if (removed.some((r) => now.memberIds.includes(r.participantId))) {
        log.error('meetings.conflict_release_failed', {
          requestId: ctx.requestId,
          detail: { ticketId },
        });
        throw new Error('A member over the limits is still in the group');
      }
      if (now.memberIds.length < MIN_ATTENDING) {
        // The approver's approval left too few: nothing is booked and everyone is re-pooled.
        if (await store.cancelTicket(ticketId, 'approver')) {
          await publish(
            'meeting.cancelled',
            { ticketId, groupId: ticket.groupId, remainingMemberIds: now.memberIds },
            ctx,
          );
        }
        return { status: 'cancelled', removed };
      }
    }
    // The store re-checks city, price and members on the locked group: a +1 may have landed.
    if (!(await store.approveTicket(ticketId, venueId))) {
      return { status: 'already_approved', removed };
    }
    log.info('meetings.approved', {
      requestId: ctx.requestId,
      detail: { ticketId, venueId, leftOut: removed.length },
    });
    await publish('meeting.approved', { ticketId, groupId: ticket.groupId, venueId }, ctx);
    await this.notify(ticket, venue, ctx);
    return { status: 'approved', removed };
  }

  /** Step 6 at approval: releases every member the meeting would put over the limits. */
  private async leaveOutOverLimit(
    ticket: StoredTicket,
    ctx: EventContext,
  ): Promise<ApproveOutcome['removed']> {
    const now = this.now();
    const others = (await this.deps.store.liveGroupsOf(ticket.memberIds)).filter(
      (g) => g.groupId !== ticket.groupId,
    );
    const removed: ApproveOutcome['removed'] = [];
    for (const participantId of ticket.memberIds) {
      const theirs = others.filter((g) => g.memberIds.includes(participantId));
      if (
        !joinBlocker(
          theirs.map((g) => g.slotDateTime),
          ticket.slotDateTime,
          now,
        )
      )
        continue;
      const { name } = await this.deps.identity.getParticipant(participantId);
      await publish(
        'member.released',
        { ticketId: ticket.ticketId, groupId: ticket.groupId, participantId, reason: 'conflict' },
        ctx,
      );
      removed.push({ participantId, name });
    }
    return removed;
  }

  /**
   * The in-app invitation exists already; email/agent copies are best effort (NFR3). They go out
   * in parallel and a slow channel is abandoned after `notifyTimeoutMs`, so approving stays well
   * inside the 5 s target of B6 whatever U7 does.
   */
  private async notify(ticket: StoredTicket, venue: Venue, ctx: EventContext): Promise<void> {
    const invitations = await this.deps.store.invitationsForTicket(ticket.ticketId);
    const timeoutMs = this.deps.notifyTimeoutMs ?? NOTIFY_TIMEOUT_MS;
    // One wait for every copy, starting now: U7's own reads count against it too.
    const deadline = Date.now() + timeoutMs;
    await Promise.all(
      invitations.map(async (invitation) => {
        const failed = (error: unknown) =>
          log.warn('meetings.notify_failed', {
            requestId: ctx.requestId,
            detail: { invitationId: invitation.invitationId, error },
          });
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const participant = await this.deps.identity.getParticipant(invitation.participantId);
          if (participant.invitationChannel === 'app') return;
          const delivery = this.deps.notifications.deliverInvitation({
            invitationId: invitation.invitationId,
            participantId: invitation.participantId,
            channel: participant.invitationChannel,
            content: {
              dateTime: ticket.slotDateTime,
              venueName: venue.name,
              address: venue.address,
              hostName: venue.hostName,
              mapUrl: mapUrl({
                venueName: venue.name,
                address: venue.address,
                city: ticket.city,
                venueMapUrl: venue.mapUrl,
              }),
            },
            deadline,
          });
          const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error('notification timed out')),
              Math.max(0, deadline - Date.now()),
            );
          });
          const result = await Promise.race([delivery, timeout]);
          if (result.status === 'failed') failed(result.error);
        } catch (error) {
          failed(error);
        } finally {
          clearTimeout(timer);
        }
      }),
    );
  }

  /** S6: the stored invitation plus length, map link, started and updated (plan steps 1-2). */
  async getInvitation(invitationId: string): Promise<InvitationView> {
    const invitation = await this.deps.store.getInvitation(invitationId);
    if (!invitation) throw new NotFound('Invitation not found');
    return {
      ...invitation,
      durationMin: MEETING_DURATION_MIN,
      mapUrl: mapUrl(invitation),
      started: meetingPhase(invitation.slotDateTime, this.now()) !== 'upcoming',
      updated: !invitation.cancelled && changedSinceAnswer(invitation),
    };
  }

  /**
   * My-meetings plan step 3 (S5 "My meetings"): the person's own upcoming and current meetings,
   * newest invitation first. A meeting they left (or were removed from) or that is over is not
   * listed; a cancelled one is, so they see it fell through. Approve and "I'll be there" keep
   * the live ones to at most 3 (step 6 limits).
   */
  async myMeetings(participantId: string): Promise<MyMeeting[]> {
    const now = this.now();
    const mine = (await this.deps.store.invitationsOf(participantId))
      .filter((i) => i.response !== 'no' && meetingPhase(i.slotDateTime, now) !== 'past')
      .reverse();
    const views = await Promise.all(mine.map((i) => this.getInvitation(i.invitationId)));
    return views
      .filter((v) => !v.removed && v.response !== 'no')
      .map((v) => ({
        invitationId: v.invitationId,
        slotDateTime: v.slotDateTime,
        venueName: v.venueName,
        address: v.address,
        city: v.city,
        mapUrl: v.mapUrl,
        pricePerPerson: v.pricePerPerson,
        reason: v.reason,
        response: v.response,
        state: myMeetingState(v),
        started: v.started,
      }));
  }

  /** "Add to calendar": the invitation as an .ics file (the caller checks ownership). */
  calendarFile(invitation: InvitationView): string {
    return invitationIcs(invitation, this.now());
  }

  /**
   * AC7.1.1-7.1.3 and meetings plan step 2. "yes" records attendance; "no" leaves the meeting
   * (member.released) and cancels it when fewer than 3 remain (meeting.cancelled). Until the
   * meeting starts the answer can change: yes -> no leaves, no -> yes rejoins (member.rejoined)
   * if the meeting is still on and the person is within the step 6 limits. Idempotent per answer.
   */
  async respond(
    invitationId: string,
    participantId: string,
    response: InvitationAnswer,
    ctx: EventContext = {},
  ): Promise<RespondResult> {
    // One answer per person at a time: two rejoins at once could both pass the step 6 check.
    return this.deps.store.withParticipantLock(participantId, () =>
      this.respondNow(invitationId, participantId, response, ctx),
    );
  }

  private async respondNow(
    invitationId: string,
    participantId: string,
    response: InvitationAnswer,
    ctx: EventContext,
  ): Promise<RespondResult> {
    const { store } = this.deps;
    const invitation = await store.getInvitation(invitationId);
    // Another participant's invitation looks the same as a missing one.
    if (!invitation || invitation.participantId !== participantId) {
      throw new NotFound('Invitation not found');
    }
    if (invitation.cancelled) return whenCancelled(invitation.response);
    if (invitation.removed) return refused('removed', invitation.response);
    if (meetingPhase(invitation.slotDateTime, this.now()) !== 'upcoming') {
      return refused('started', invitation.response);
    }
    if (invitation.response === response) {
      // The same answer again: after a venue or time change it confirms the new details.
      if (changedSinceAnswer(invitation))
        await store.recordResponse(invitationId, response, response);
      return standing(response, false);
    }
    if (response === 'yes' && invitation.response === 'no') {
      const blocker = await this.blockerFor(participantId, invitation);
      if (blocker) return refused(blocker, 'no');
    }

    // Lost a race: another request changed the answer first (that answer stands), or the meeting
    // was cancelled in between (nothing was recorded).
    if (!(await store.recordResponse(invitationId, response, invitation.response))) {
      const current = await store.getInvitation(invitationId);
      if (!current) throw new NotFound('Invitation not found');
      if (current.cancelled || current.response === null) return whenCancelled(current.response);
      if (current.removed) return refused('removed', current.response);
      return standing(current.response, false);
    }

    const ticket = (await store.getTicket(invitation.ticketId))!;
    if (response === 'yes') {
      if (invitation.response === 'no') {
        await publish(
          'member.rejoined',
          { ticketId: ticket.ticketId, groupId: ticket.groupId, participantId },
          ctx,
        );
      }
      return standing('yes', false);
    }
    const meetingCancelled = await this.release(ticket, participantId, 'declined', ctx);
    return { outcome: 'left', response: 'no', meetingCancelled };
  }

  /** Step 6 for one person joining this invitation's meeting (their other live groups). */
  private async blockerFor(
    participantId: string,
    invitation: StoredInvitation,
  ): Promise<'limit' | 'overlap' | null> {
    const ticket = (await this.deps.store.getTicket(invitation.ticketId))!;
    const others = (await this.deps.store.liveGroupsOf([participantId]))
      .filter((g) => g.groupId !== ticket.groupId && g.memberIds.includes(participantId))
      .map((g) => g.slotDateTime);
    return joinBlocker(others, invitation.slotDateTime, this.now());
  }

  /**
   * A member leaves an approved meeting (declined or removed): member.released, then the meeting
   * is cancelled when fewer than 3 have not declined (meeting.cancelled). True when cancelled.
   */
  private async release(
    ticket: StoredTicket,
    participantId: string,
    reason: EventMap['member.released']['reason'],
    ctx: EventContext,
  ): Promise<boolean> {
    const { store } = this.deps;
    await publish(
      'member.released',
      { ticketId: ticket.ticketId, groupId: ticket.groupId, participantId, reason },
      ctx,
    );
    const remaining = (await store.invitationsForTicket(ticket.ticketId))
      .filter((i) => i.response !== 'no')
      .map((i) => i.participantId);
    if (remaining.length >= MIN_ATTENDING) return false;
    if (!(await store.cancelTicket(ticket.ticketId, 'too_few'))) return false;
    log.info('meetings.cancelled', {
      requestId: ctx.requestId,
      detail: { ticketId: ticket.ticketId, by: 'too_few' },
    });
    await publish(
      'meeting.cancelled',
      { ticketId: ticket.ticketId, groupId: ticket.groupId, remainingMemberIds: remaining },
      ctx,
    );
    return true;
  }

  /**
   * Meetings plan step 4: the approver cancels a pending, upcoming or current meeting. The
   * ticket becomes cancelled and meeting.cancelled lets U3 cancel the group and re-pool the
   * members; S5 and S6 then show "cancelled". Idempotent. Email/agent notices wait for U7.
   */
  async cancelMeeting(ticketId: string, ctx: EventContext = {}): Promise<CancelResult> {
    const { store } = this.deps;
    const ticket = await store.getTicket(ticketId);
    if (!ticket) throw new NotFound('Ticket not found');
    if (ticket.status === 'cancelled') return 'already_cancelled';
    if (ticket.status === 'approved' && meetingPhase(ticket.slotDateTime, this.now()) === 'past') {
      throw new ValidationError('ticketId', 'This meeting is already over');
    }
    const remaining =
      ticket.status === 'approved'
        ? (await store.invitationsForTicket(ticketId))
            .filter((i) => i.response !== 'no')
            .map((i) => i.participantId)
        : ticket.memberIds;
    if (!(await store.cancelTicket(ticketId, 'approver'))) return 'already_cancelled';
    log.info('meetings.cancelled', {
      requestId: ctx.requestId,
      detail: { ticketId, by: 'approver', people: remaining.length },
    });
    await publish(
      'meeting.cancelled',
      { ticketId, groupId: ticket.groupId, remainingMemberIds: remaining },
      ctx,
    );
    return 'cancelled';
  }

  /** Steps 5: only an approved meeting that has not started can change. */
  private async upcomingTicket(ticketId: string): Promise<StoredTicket> {
    const ticket = await this.deps.store.getTicket(ticketId);
    if (!ticket) throw new NotFound('Ticket not found');
    if (
      ticket.status !== 'approved' ||
      meetingPhase(ticket.slotDateTime, this.now()) !== 'upcoming'
    ) {
      throw new ValidationError('ticketId', 'Only upcoming approved meetings can change');
    }
    return ticket;
  }

  /** Meetings plan step 5: another venue in the same city, within the budget cap (C4). */
  async changeVenue(
    ticketId: string,
    venueId: string,
    ctx: EventContext = {},
  ): Promise<ChangeResult> {
    const ticket = await this.upcomingTicket(ticketId);
    const venue = await this.deps.store.findVenue(venueId);
    if (!venue || venue.city !== ticket.city || venue.pricePerPerson > ticket.budgetCap) {
      throw new ValidationError('venueId', 'Choose a venue in the meeting city within the budget');
    }
    if (ticket.venueId === venueId) return 'unchanged';
    if (!(await this.deps.store.changeVenue(ticketId, venueId))) {
      throw new ValidationError('ticketId', 'Only upcoming approved meetings can change');
    }
    log.info('meetings.venue_changed', { requestId: ctx.requestId, detail: { ticketId, venueId } });
    return 'changed';
  }

  /**
   * Meetings plan step 5: a slot every remaining member shares, on its next date (AC4.2.3),
   * refused when it would overlap another meeting of any member (step 6). U3 moves the group on
   * meeting.rescheduled; the change is checked, so a failed handler is not reported as done.
   */
  async changeTime(ticketId: string, slot: Slot, ctx: EventContext = {}): Promise<ChangeResult> {
    const { store, identity } = this.deps;
    const ticket = await this.upcomingTicket(ticketId);
    const now = this.now();
    const staying = (await store.invitationsForTicket(ticketId))
      .filter((i) => i.response !== 'no')
      .map((i) => i.participantId);
    const people = await Promise.all(staying.map((id) => identity.getParticipant(id)));
    if (!people.every((p) => p.freeSlots.includes(slot))) {
      throw new ValidationError('slot', 'Not every member is free at that time');
    }
    const slotDateTime = nextSlotDateTime(slot, now);
    if (slotDateTime === ticket.slotDateTime) return 'unchanged';
    const others = (await store.liveGroupsOf(staying)).filter((g) => g.groupId !== ticket.groupId);
    const clash = staying.filter((id) =>
      joinBlocker(
        others.filter((g) => g.memberIds.includes(id)).map((g) => g.slotDateTime),
        slotDateTime,
        now,
      ),
    );
    if (clash.length > 0) {
      throw new ValidationError(
        'slot',
        `That time overlaps another meeting of ${clash.length} member(s)`,
      );
    }
    await publish(
      'meeting.rescheduled',
      { ticketId, groupId: ticket.groupId, sharedSlot: slot, slotDateTime },
      ctx,
    );
    if ((await store.getTicket(ticketId))?.slotDateTime !== slotDateTime) {
      log.error('meetings.reschedule_failed', { requestId: ctx.requestId, detail: { ticketId } });
      throw new Error('Meeting was not rescheduled');
    }
    await store.markUpdated(ticketId);
    log.info('meetings.time_changed', { requestId: ctx.requestId, detail: { ticketId, slot } });
    return 'changed';
  }

  /**
   * Meetings plan step 5: the approver removes a member. Same effect as that member declining
   * (member.released, cancelled below 3), except they cannot rejoin.
   */
  async removeMember(
    ticketId: string,
    participantId: string,
    ctx: EventContext = {},
  ): Promise<RemoveResult> {
    const { store } = this.deps;
    const ticket = await this.upcomingTicket(ticketId);
    // Under the person's lock, so a rejoin cannot land between reading the answer and removing.
    return store.withParticipantLock(participantId, async () => {
      const invitation = (await store.invitationsForTicket(ticketId)).find(
        (i) => i.participantId === participantId,
      );
      if (!invitation) throw new NotFound('Member not found');
      if (!(await store.removeInvitee(invitation.invitationId))) {
        return { status: 'already_removed', meetingCancelled: false };
      }
      log.info('meetings.member_removed', { requestId: ctx.requestId, detail: { ticketId } });
      // Someone who had already declined was released then; only the removal mark is new.
      const meetingCancelled =
        invitation.response === 'no'
          ? false
          : await this.release(ticket, participantId, 'removed', ctx);
      return { status: 'removed', meetingCancelled };
    });
  }

  /**
   * S5 (W4): `updated` when a live meeting changed since the person's answer, else `invited` for
   * their next live meeting, else `cancelled` when their latest meeting was cancelled (and they
   * had not left it). Someone who left has nothing to show (U3 puts them back in the pool).
   */
  async getStatus(participantId: string): Promise<Status | null> {
    const mine = await this.deps.store.invitationsOf(participantId);
    const now = this.now();
    const live = mine
      .filter(
        (i) =>
          i.ticketStatus === 'approved' &&
          i.response !== 'no' &&
          meetingPhase(i.slotDateTime, now) !== 'past',
      )
      .sort((a, b) => a.slotDateTime.localeCompare(b.slotDateTime));
    const changed = live.find(changedSinceAnswer);
    if (changed) return { state: 'updated', invitationId: changed.invitationId };
    if (live[0]) return { state: 'invited', invitationId: live[0].invitationId };
    const latest: ParticipantInvitation | undefined = mine.at(-1);
    if (latest?.ticketStatus === 'cancelled' && latest.response !== 'no') {
      return { state: 'cancelled' };
    }
    return null;
  }

  private baseView(t: StoredTicket) {
    return {
      ticketId: t.ticketId,
      groupId: t.groupId,
      status: t.status,
      city: t.city,
      memberCount: t.memberIds.length,
      slotDateTime: t.slotDateTime,
      budgetCap: t.budgetCap,
      reason: t.reason,
    };
  }
}
