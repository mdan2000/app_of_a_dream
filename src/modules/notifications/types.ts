/** U7 Notifications: invitation copies by email and through the person's agent (C5, FR8.2-8.3). */
import type { NotificationChannel } from '@/contracts/notifications';

export type DeliveryStatus = 'sent' | 'queued' | 'failed';

export interface DeliveryOutcome {
  status: DeliveryStatus;
  error?: string;
  providerMessageId?: string;
}

export interface DeliveryRecord extends DeliveryOutcome {
  invitationId: string;
  channel: NotificationChannel;
  attempts: number;
}

/** delivery_record: one row per invitation and channel, updated on every attempt. */
export interface DeliveryStore {
  find(invitationId: string, channel: NotificationChannel): Promise<DeliveryRecord | null>;
  /** Creates the row or updates it, counting the attempt. */
  record(
    invitationId: string,
    channel: NotificationChannel,
    outcome: DeliveryOutcome,
  ): Promise<void>;
}

export interface EmailMessage {
  to: { email: string; name: string };
  subject: string;
  html: string;
  text: string;
}

/** Sends one email; throws when the provider refuses it or cannot be reached. */
export interface EmailSender {
  /** `timeoutMs`: at most this long for the provider call (the caller's remaining time). */
  send(message: EmailMessage, options?: { timeoutMs?: number }): Promise<{ messageId?: string }>;
}

/** C6 client: offers an invitation to the person's connected agent through U6. */
export interface AgentInvitationClient {
  /** `queued` (202) or `no_connected_agent` (404); throws on anything else. */
  queue(
    input: {
      participantId: string;
      invitationId: string;
      content: Record<string, unknown>;
    },
    options?: { timeoutMs?: number },
  ): Promise<'queued' | 'no_connected_agent'>;
}
