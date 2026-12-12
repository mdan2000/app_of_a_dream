/** C8 `/api/me/status` — states and the StatusProvider registered by U3 and U4 (W4). */

export const STATUS_STATES = [
  'waiting',
  'not_this_round',
  'out_of_area',
  'invited',
  'updated',
  'cancelled',
] as const;
export type StatusState = (typeof STATUS_STATES)[number];

export interface Status {
  state: StatusState;
  invitationId?: string;
}

export interface StatusProvider {
  /** The provider's view of this participant, or null when it has nothing to say. */
  getStatus(participantId: string): Promise<Status | null>;
}

/**
 * Highest first: cancelled > updated > invited > not_this_round > waiting (W4). `updated` is an
 * invitation whose venue or time changed since the person's answer (meetings plan step 5).
 */
export const STATUS_PRECEDENCE: readonly StatusState[] = [
  'cancelled',
  'updated',
  'invited',
  'not_this_round',
  'waiting',
];
