import type { City } from '@/contracts/identity';
import type { Venue } from '@/contracts/venues';

export type TicketStatus = 'pending' | 'approved' | 'cancelled';
export type InvitationAnswer = 'yes' | 'no';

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
}

export interface Attendance {
  accepted: number;
  declined: number;
  noAnswer: number;
}

/** C8 TicketView for S7: pending tickets carry usable venues, approved ones the attendance. */
export interface TicketView {
  ticketId: string;
  groupId: string;
  status: 'pending' | 'approved';
  city: City;
  memberCount: number;
  slotDateTime: string;
  budgetCap: number;
  reason: string;
  venues: Venue[];
  /** Approved tickets only (AC7.1.4). */
  venueName?: string;
  attendance?: Attendance;
}

/** What S6 shows: time, place and host only, never the other members (AC6.1.1). */
export interface InvitationView {
  invitationId: string;
  ticketId: string;
  participantId: string;
  slotDateTime: string;
  venueName: string;
  address: string;
  /** City of the booked venue; never the participant's current city, which can change later. */
  city: City;
  hostName: string;
  response: InvitationAnswer | null;
  /** The meeting was cancelled (fewer than 3 attending). */
  cancelled: boolean;
}

export interface InvitationRecord {
  invitationId: string;
  participantId: string;
  response: InvitationAnswer | null;
}

export interface LatestInvitation {
  invitationId: string;
  response: InvitationAnswer | null;
  ticketStatus: TicketStatus;
}

export interface MeetingsStore {
  createTicketIfAbsent(groupId: string): Promise<void>;
  getTicket(ticketId: string): Promise<StoredTicket | null>;
  listTickets(status: 'pending' | 'approved'): Promise<StoredTicket[]>;
  findVenue(venueId: string): Promise<Venue | null>;
  venuesFor(city: City, budgetCap: number): Promise<Venue[]>;
  /**
   * Atomically pending -> approved plus one invitation per member, judged on the group as it is
   * at commit time (a U3 +1 may have added a member and lowered the cap since it was read).
   * False when not pending; throws ValidationError when the venue no longer fits the group.
   */
  approveTicket(ticketId: string, venueId: string): Promise<boolean>;
  invitationsForTicket(ticketId: string): Promise<InvitationRecord[]>;
  getInvitation(invitationId: string): Promise<InvitationView | null>;
  latestInvitation(participantId: string): Promise<LatestInvitation | null>;
  /**
   * Stores the first answer only, and only while the meeting is approved; false when the
   * invitation was already answered or the meeting is no longer approved (cancelled).
   */
  recordResponse(invitationId: string, response: InvitationAnswer): Promise<boolean>;
  /** approved -> cancelled; false when the ticket was not approved. */
  cancelTicket(ticketId: string): Promise<boolean>;
}

export type ApproveResult = 'approved' | 'already_approved';

export interface RespondResult {
  /** `recorded` for yes, `left` for no, `cancelled` when the meeting was already cancelled. */
  outcome: 'recorded' | 'left' | 'cancelled';
  /** The answer that stands (the first one is final); null when cancelled before any answer. */
  response: InvitationAnswer | null;
  meetingCancelled: boolean;
}
