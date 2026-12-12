import type { EventContext, EventMap } from '@/contracts/events';
import type { IdentityPort } from '@/contracts/identity';
import type { NotificationsPort } from '@/contracts/notifications';
import type { Status, StatusProvider } from '@/contracts/status';
import { NotFound, ValidationError } from '@/lib/errors';
import { publish } from '@/lib/events';
import { log } from '@/lib/log';
import type {
  ApproveResult,
  Attendance,
  InvitationAnswer,
  InvitationView,
  MeetingsStore,
  RespondResult,
  StoredTicket,
  TicketView,
} from './types';

/** AC7.1.3: a meeting needs at least this many people still attending. */
export const MIN_ATTENDING = 3;

export interface MeetingsDeps {
  store: MeetingsStore;
  identity: Pick<IdentityPort, 'getParticipant'>;
  /** C5. U7 lands later; until then a fake is wired in. */
  notifications: NotificationsPort;
}

export class MeetingsService implements StatusProvider {
  constructor(private readonly deps: MeetingsDeps) {}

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
      })),
    );
  }

  /** AC7.1.4: approved meetings with accepted / declined / no-answer counts. */
  async listApproved(): Promise<TicketView[]> {
    const tickets = await this.deps.store.listTickets('approved');
    return Promise.all(
      tickets.map(async (t) => {
        const venue = t.venueId ? await this.deps.store.findVenue(t.venueId) : null;
        return {
          ...this.baseView(t),
          venues: [],
          venueName: venue?.name,
          attendance: await this.attendance(t.ticketId),
        };
      }),
    );
  }

  async attendance(ticketId: string): Promise<Attendance> {
    const invitations = await this.deps.store.invitationsForTicket(ticketId);
    return {
      accepted: invitations.filter((i) => i.response === 'yes').length,
      declined: invitations.filter((i) => i.response === 'no').length,
      noAnswer: invitations.filter((i) => i.response === null).length,
    };
  }

  /** AC5.2.1-5.2.3: only a venue in the ticket's city at or under its cap; idempotent. */
  async approve(ticketId: string, venueId: string, ctx: EventContext = {}): Promise<ApproveResult> {
    const { store } = this.deps;
    const ticket = await store.getTicket(ticketId);
    if (!ticket) throw new NotFound('Ticket not found');
    if (ticket.status !== 'pending') return 'already_approved';
    const venue = await store.findVenue(venueId);
    if (!venue || venue.city !== ticket.city || venue.pricePerPerson > ticket.budgetCap) {
      throw new ValidationError('venueId', 'Choose a venue in the ticket city within the budget');
    }
    if (!(await store.approveTicket(ticketId, venueId, ticket.memberIds))) {
      return 'already_approved';
    }
    log.info('meetings.approved', { requestId: ctx.requestId, detail: { ticketId, venueId } });
    await publish('meeting.approved', { ticketId, groupId: ticket.groupId, venueId }, ctx);
    await this.notify(ticket, venue, ctx);
    return 'approved';
  }

  /** The in-app invitation exists already; email/agent copies are best effort (NFR3). */
  private async notify(
    ticket: StoredTicket,
    venue: { name: string; address: string; hostName: string },
    ctx: EventContext,
  ): Promise<void> {
    const invitations = await this.deps.store.invitationsForTicket(ticket.ticketId);
    for (const invitation of invitations) {
      try {
        const participant = await this.deps.identity.getParticipant(invitation.participantId);
        if (participant.invitationChannel === 'app') continue;
        const result = await this.deps.notifications.deliverInvitation({
          invitationId: invitation.invitationId,
          participantId: invitation.participantId,
          channel: participant.invitationChannel,
          content: {
            dateTime: ticket.slotDateTime,
            venueName: venue.name,
            address: venue.address,
            hostName: venue.hostName,
          },
        });
        if (result.status === 'failed') {
          log.warn('meetings.notify_failed', {
            requestId: ctx.requestId,
            detail: { invitationId: invitation.invitationId, error: result.error },
          });
        }
      } catch (error) {
        log.warn('meetings.notify_failed', {
          requestId: ctx.requestId,
          detail: { invitationId: invitation.invitationId, error },
        });
      }
    }
  }

  async getInvitation(invitationId: string): Promise<InvitationView> {
    const invitation = await this.deps.store.getInvitation(invitationId);
    if (!invitation) throw new NotFound('Invitation not found');
    return invitation;
  }

  /**
   * AC7.1.1-7.1.3. "yes" records attendance. "no" leaves the meeting (member.released); when
   * fewer than 3 remain the meeting is cancelled (meeting.cancelled). Idempotent per answer.
   */
  async respond(
    invitationId: string,
    participantId: string,
    response: InvitationAnswer,
    ctx: EventContext = {},
  ): Promise<RespondResult> {
    const { store } = this.deps;
    const invitation = await store.getInvitation(invitationId);
    // Another participant's invitation looks the same as a missing one.
    if (!invitation || invitation.participantId !== participantId) {
      throw new NotFound('Invitation not found');
    }
    if (invitation.response === 'no') {
      return { outcome: 'left', meetingCancelled: invitation.cancelled };
    }
    if (invitation.cancelled) return { outcome: 'cancelled', meetingCancelled: true };

    if (response === 'yes') {
      if (invitation.response !== 'yes') await store.recordResponse(invitationId, 'yes');
      return { outcome: 'recorded', meetingCancelled: false };
    }

    await store.recordResponse(invitationId, 'no');
    const ticket = (await store.getTicket(invitation.ticketId))!;
    await publish(
      'member.released',
      { ticketId: ticket.ticketId, groupId: ticket.groupId, participantId, reason: 'declined' },
      ctx,
    );
    const remaining = (await store.invitationsForTicket(ticket.ticketId))
      .filter((i) => i.response !== 'no')
      .map((i) => i.participantId);
    let meetingCancelled = false;
    if (remaining.length < MIN_ATTENDING && (await store.cancelTicket(ticket.ticketId))) {
      meetingCancelled = true;
      await publish(
        'meeting.cancelled',
        { ticketId: ticket.ticketId, groupId: ticket.groupId, remainingMemberIds: remaining },
        ctx,
      );
    }
    return { outcome: 'left', meetingCancelled };
  }

  /** `invited` / `cancelled`; someone who left has nothing to show (U3 puts them back in the pool). */
  async getStatus(participantId: string): Promise<Status | null> {
    const latest = await this.deps.store.latestInvitation(participantId);
    if (!latest || latest.response === 'no') return null;
    if (latest.ticketStatus === 'cancelled') return { state: 'cancelled' };
    return { state: 'invited', invitationId: latest.invitationId };
  }

  private baseView(t: StoredTicket) {
    return {
      ticketId: t.ticketId,
      groupId: t.groupId,
      status: t.status as 'pending' | 'approved',
      city: t.city,
      memberCount: t.memberIds.length,
      slotDateTime: t.slotDateTime,
      budgetCap: t.budgetCap,
      reason: t.reason,
    };
  }
}
