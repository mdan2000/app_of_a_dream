import type { City, Slot } from '@/contracts/identity';
import type { Venue } from '@/contracts/venues';
import type { MeetingPhase } from '@/lib/meeting-time';

export type TicketStatus = 'pending' | 'approved' | 'cancelled';
export type InvitationAnswer = 'yes' | 'no';
/** Who cancelled a meeting: the approver, or declines that left fewer than 3 (C1 cancelled_by). */
export type CancelledBy = 'approver' | 'too_few';

export interface StoredTicket {
  ticketId: string;
  groupId: string;
  status: TicketStatus;
  venueId: string | null;
  city: City;
  memberIds: string[];
  slotDateTime: string;
  budgetCap: number;
  reason: string;
  /** Who cancelled it; null while it is not cancelled. */
  cancelledBy: CancelledBy | null;
}

export interface Attendance {
  accepted: number;
  declined: number;
  noAnswer: number;
}

/** One invited member as the approver sees them (meetings plan step 3). */
export interface Attendee {
  participantId: string;
  name: string;
  response: InvitationAnswer | null;
  /** Removed by the approver (counted as declined). */
  removed: boolean;
}

/**
 * C8 TicketView for S7: pending tickets carry usable venues; approved (and cancelled) ones the
 * time phase, venue and attendance with names; upcoming ones also what they may change to.
 */
export interface TicketView {
  ticketId: string;
  groupId: string;
  status: TicketStatus;
  city: City;
  memberCount: number;
  slotDateTime: string;
  budgetCap: number;
  reason: string;
  /** Pending: venues to approve with; upcoming: venues to move to (same city, within the cap). */
  venues: Venue[];
  /** Approved and cancelled tickets: upcoming, current (started < 2 h ago) or past. */
  phase?: MeetingPhase;
  venueId?: string;
  venueName?: string;
  attendance?: Attendance;
  attendees?: Attendee[];
  /** Upcoming only: the slots every remaining member shares (meetings plan step 5). */
  slots?: Slot[];
  /**
   * Pending only (fairness plan step 6): of the group's member pairs, how many never met in an
   * approved meeting where neither declined. Computed when shown; absent without the history.
   */
  newFaces?: { newPairs: number; pairs: number };
}

/** S7 tabs other than Pending (meetings plan step 3). */
export type MeetingScope = 'upcoming' | 'current' | 'past';

/** One invitation as the store reads it (S6 data before the service adds the derived parts). */
export interface StoredInvitation {
  invitationId: string;
  ticketId: string;
  participantId: string;
  slotDateTime: string;
  venueName: string;
  address: string;
  /** City of the booked venue; never the participant's current city, which can change later. */
  city: City;
  hostName: string;
  /** The venue's price per person (EUR). */
  pricePerPerson: number;
  /** The group's "why we matched you". */
  reason: string;
  response: InvitationAnswer | null;
  /** When the current answer was given (ISO), null before any answer. */
  respondedAt: string | null;
  /** When the meeting's venue or time last changed (ISO), null if it never did. */
  updatedAt: string | null;
  /** The approver removed this member (stored as a "no" that cannot be changed). */
  removed: boolean;
  /** The meeting was cancelled (fewer than 3 attending, or by the approver). */
  cancelled: boolean;
  /** The venue's own place link (venue.map_url), null when it has none (my-meetings step 1). */
  venueMapUrl: string | null;
}

/**
 * What S6 shows: time, place, host, price, the group's reason and the meeting length; never the
 * other members (AC6.1.1).
 */
export interface InvitationView extends StoredInvitation {
  /** Always MEETING_DURATION_MIN (2 hours). */
  durationMin: number;
  /** The venue's place link, or a Google Maps search for it (my-meetings plan step 2). */
  mapUrl: string;
  /** The meeting has started: answers can no longer change (meetings plan step 2). */
  started: boolean;
  /** The venue or time changed after the person's last answer (S5 "Meeting updated"). */
  updated: boolean;
}

/** S5 "My meetings" card state (my-meetings plan step 3). */
export type MyMeetingState = 'invited' | 'going' | 'cancelled' | 'updated';

/** One row of GET /api/me/meetings: the person's own upcoming or current meeting. */
export interface MyMeeting {
  invitationId: string;
  slotDateTime: string;
  venueName: string;
  address: string;
  city: City;
  /** The venue's place link, or a map search for it. */
  mapUrl: string;
  pricePerPerson: number;
  reason: string;
  /** The person's standing answer (never "no": a meeting they left is not listed). */
  response: InvitationAnswer | null;
  state: MyMeetingState;
  /** The meeting has started: answers can no longer change. */
  started: boolean;
}

/** One of a person's invitations, for the S5 status (oldest first). */
export interface ParticipantInvitation {
  invitationId: string;
  ticketId: string;
  response: InvitationAnswer | null;
  ticketStatus: TicketStatus;
  slotDateTime: string;
  respondedAt: string | null;
  updatedAt: string | null;
}

/** A pending or approved group someone is in (meetings plan step 6). */
export interface LiveGroup {
  groupId: string;
  memberIds: string[];
  slotDateTime: string;
}

export interface InvitationRecord {
  invitationId: string;
  participantId: string;
  response: InvitationAnswer | null;
  /** Removed by the approver (meetings plan step 5). */
  removed: boolean;
}

export interface MeetingsStore {
  createTicketIfAbsent(groupId: string): Promise<void>;
  getTicket(ticketId: string): Promise<StoredTicket | null>;
  listTickets(status: TicketStatus): Promise<StoredTicket[]>;
  findVenue(venueId: string): Promise<Venue | null>;
  venuesFor(city: City, budgetCap: number): Promise<Venue[]>;
  /**
   * Atomically pending -> approved plus one invitation per member, judged on the group as it is
   * at commit time (a U3 +1 may have added a member and lowered the cap since it was read).
   * False when not pending; throws ValidationError when the venue no longer fits the group.
   */
  approveTicket(ticketId: string, venueId: string): Promise<boolean>;
  invitationsForTicket(ticketId: string): Promise<InvitationRecord[]>;
  getInvitation(invitationId: string): Promise<StoredInvitation | null>;
  /** Every invitation of the person, oldest first, with its meeting's state and time. */
  invitationsOf(participantId: string): Promise<ParticipantInvitation[]>;
  /**
   * Compare-and-set: stores `response` only while the stored answer is still `expected` (null =
   * not answered yet), the meeting is approved and the member was not removed; refreshes
   * responded_at. False when another answer, a cancellation or a removal got there first.
   */
  recordResponse(
    invitationId: string,
    response: InvitationAnswer,
    expected?: InvitationAnswer | null,
  ): Promise<boolean>;
  /**
   * -> cancelled, recording who and when. `too_few` cancels an approved meeting only; the
   * approver may cancel a pending or an approved one. False when nothing changed.
   */
  cancelTicket(ticketId: string, by?: CancelledBy): Promise<boolean>;
  /** The pending or approved groups any of these people are in (meetings plan step 6). */
  liveGroupsOf(participantIds: string[]): Promise<LiveGroup[]>;
  /** An approved ticket moves to another venue and its invitations are marked updated. */
  changeVenue(ticketId: string, venueId: string): Promise<boolean>;
  /** Marks every invitation of the ticket updated now (venue or time changed). */
  markUpdated(ticketId: string): Promise<void>;
  /**
   * The approver removes a member from an approved meeting: the answer becomes a "no" that
   * cannot change. False when already removed or the meeting is not approved.
   */
  removeInvitee(invitationId: string): Promise<boolean>;
  /**
   * Runs `task` while no other `withParticipantLock` for the same person runs (in any process):
   * a rejoin's limit check and its write cannot interleave with another rejoin or a removal.
   */
  withParticipantLock<T>(participantId: string, task: () => Promise<T>): Promise<T>;
}

/** `closed`: the ticket was cancelled earlier, or its meeting time has already come. */
export type ApproveResult = 'approved' | 'already_approved' | 'cancelled' | 'closed';
/** Approve plus the members left out by the step 6 limits (and told to the approver). */
export interface ApproveOutcome {
  status: ApproveResult;
  removed: Array<{ participantId: string; name: string }>;
}
export type CancelResult = 'cancelled' | 'already_cancelled';
export type ChangeResult = 'changed' | 'unchanged';
export interface RemoveResult {
  status: 'removed' | 'already_removed';
  meetingCancelled: boolean;
}

/** Why an answer could not change (meetings plan steps 2 and 6). */
export type RefusedReason = 'started' | 'removed' | 'limit' | 'overlap';

export interface RespondResult {
  /**
   * `recorded` for yes, `left` for no, `cancelled` when the meeting was already cancelled,
   * `refused` when the answer cannot change (see `reason`).
   */
  outcome: 'recorded' | 'left' | 'cancelled' | 'refused';
  /** The answer that stands; null when there is none. */
  response: InvitationAnswer | null;
  meetingCancelled: boolean;
  reason?: RefusedReason;
}
