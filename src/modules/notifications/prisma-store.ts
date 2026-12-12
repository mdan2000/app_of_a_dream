import type { PrismaClient } from '@prisma/client';
import type { NotificationChannel } from '@/contracts/notifications';
import { withDb } from '@/lib/db';
import type { DeliveryOutcome, DeliveryRecord, DeliveryStore } from './types';

/** delivery_record over Postgres (U7 owns the table). */
export class PrismaDeliveryStore implements DeliveryStore {
  constructor(private readonly db: PrismaClient) {}

  async find(invitationId: string, channel: NotificationChannel): Promise<DeliveryRecord | null> {
    const row = await withDb(() =>
      this.db.deliveryRecord.findUnique({
        where: { invitationId_channel: { invitationId, channel } },
      }),
    );
    if (!row) return null;
    return {
      invitationId: row.invitationId,
      channel: row.channel,
      status: row.status,
      attempts: row.attempts,
      ...(row.error ? { error: row.error } : {}),
      ...(row.providerMessageId ? { providerMessageId: row.providerMessageId } : {}),
    };
  }

  async record(
    invitationId: string,
    channel: NotificationChannel,
    outcome: DeliveryOutcome,
  ): Promise<void> {
    const data = {
      status: outcome.status,
      error: outcome.error ?? null,
      providerMessageId: outcome.providerMessageId ?? null,
    };
    await withDb(() =>
      this.db.deliveryRecord.upsert({
        where: { invitationId_channel: { invitationId, channel } },
        create: { invitationId, channel, ...data },
        update: { ...data, attempts: { increment: 1 } },
      }),
    );
  }
}
