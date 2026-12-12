import type { Participant, Slot } from '@/contracts/identity';
import type { Venue, VenueLookup } from '@/contracts/venues';
import type { IdentityRepository } from '@/modules/identity/repository';
import type { MatchingStore } from '@/modules/matching/store';
import type { StoredGroup } from '@/modules/matching/types';

/** What the U3 shared suites need, on the in-memory fakes or on real Postgres. */
export interface MatchingWorld {
  identityRepo: IdentityRepository;
  store: MatchingStore;
  venues: VenueLookup;
  addParticipant(
    fields: Partial<Participant> & { name: string; email: string },
  ): Promise<Participant>;
  addVenue(venue: Omit<Venue, 'venueId'>): Promise<Venue>;
  /** Stands in for U4: one ticket for the group (what the ticket stub does on group.formed). */
  createTicket(groupId: string): Promise<void>;
  /** Every group, any status, oldest first. */
  listGroups(): Promise<StoredGroup[]>;
  /** A live group with a ticket (as U3 + U4 would leave it), for the step 6 rules. */
  addGroup(input: {
    memberIds: string[];
    sharedSlot: Slot;
    slotDateTime: string;
    status?: 'pending' | 'approved';
  }): Promise<string>;
  /**
   * A meeting as U4 leaves it (fairness plan step 1): a group with its ticket in `ticketStatus`
   * and, unless pending, one invitation per member with the given answers.
   */
  addMeeting(input: {
    memberIds: string[];
    slotDateTime: string;
    ticketStatus: 'pending' | 'approved' | 'cancelled';
    approvedAt?: Date;
    declined?: string[];
    accepted?: string[];
    removed?: string[];
  }): Promise<string>;
}
