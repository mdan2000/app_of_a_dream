/** C3 — in-process domain events (web app). Payloads are the AsyncAPI shapes. */
import type { City, Slot } from './identity';

export interface EventMap {
  'profile.completed': { participantId: string; city: City };
  'group.formed': {
    groupId: string;
    city: City;
    memberIds: string[];
    sharedSlot: Slot;
    /** ISO-8601 */
    slotDateTime: string;
    budgetCap: number;
    reason: string;
  };
  'meeting.approved': { ticketId: string; groupId: string; venueId: string };
  'member.released': {
    ticketId: string;
    groupId: string;
    participantId: string;
    reason: 'declined';
  };
  'meeting.cancelled': { ticketId: string; groupId: string; remainingMemberIds: string[] };
}

export type EventName = keyof EventMap;

/** Correlation context passed to every handler (NFR9.1). */
export interface EventContext {
  requestId?: string;
}

export type EventHandler<E extends EventName> = (
  payload: EventMap[E],
  ctx: EventContext,
) => void | Promise<void>;
