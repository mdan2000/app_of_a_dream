import type { NotificationChannel } from '@/contracts/notifications';
import type { DeliveryOutcome, DeliveryRecord, DeliveryStore } from '@/modules/notifications/types';

/** delivery_record in memory, keyed by invitation and channel like the unique index. */
export class MemoryDeliveryStore implements DeliveryStore {
  readonly rows = new Map<string, DeliveryRecord>();

  async find(invitationId: string, channel: NotificationChannel) {
    const row = this.rows.get(`${invitationId}:${channel}`);
    return row ? { ...row } : null;
  }

  async record(invitationId: string, channel: NotificationChannel, outcome: DeliveryOutcome) {
    const key = `${invitationId}:${channel}`;
    const attempts = (this.rows.get(key)?.attempts ?? 0) + 1;
    const { status, error, providerMessageId } = outcome;
    this.rows.set(key, {
      invitationId,
      channel,
      status,
      attempts,
      ...(error ? { error } : {}),
      ...(providerMessageId ? { providerMessageId } : {}),
    });
  }
}
