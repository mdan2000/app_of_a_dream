/** C8 `/api/me/status` — states and the StatusProvider registered by U3 and U4 (W4). */

export const STATUS_STATES = [
  'waiting',
  'not_this_round',
  'out_of_area',
  'invited',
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

/** Highest first: cancelled > invited > not_this_round > waiting (W4). */
export const STATUS_PRECEDENCE: readonly StatusState[] = [
  'cancelled',
  'invited',
  'not_this_round',
  'waiting',
];
