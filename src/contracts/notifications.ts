/** C5 — NotificationsPort (owner U7). U4 calls it after the in-app invitation exists. */
export type NotificationChannel = 'email' | 'agent';

export interface InvitationContent {
  dateTime: string;
  venueName: string;
  address: string;
  hostName: string;
  /** The place link (venue's own, or a map search); additive, my-meetings plan step 2. */
  mapUrl?: string;
}

export interface NotificationsPort {
  /** Never throws: failures are returned (and logged by U7 in delivery_record). */
  deliverInvitation(input: {
    invitationId: string;
    participantId: string;
    channel: NotificationChannel;
    content: InvitationContent;
  }): Promise<{ status: 'sent' | 'queued' | 'failed'; error?: string }>;
}
