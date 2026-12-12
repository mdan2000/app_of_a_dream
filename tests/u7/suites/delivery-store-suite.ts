/**
 * DeliveryStore behaviour, shared by the in-memory unit run and the real-Postgres integration run
 * (migration 20261212190000_u7_delivery_record).
 */
import { beforeEach, expect, it } from 'vitest';
import type { DeliveryStore } from '@/modules/notifications/types';

export interface DeliveryWorld {
  store: DeliveryStore;
  /** An existing invitation id (delivery_record has a foreign key to invitation). */
  addInvitation(): Promise<string>;
}

export function deliveryStoreBehaviour(makeWorld: () => DeliveryWorld | Promise<DeliveryWorld>) {
  let world: DeliveryWorld;
  beforeEach(async () => {
    world = await makeWorld();
  });

  it('has nothing for an invitation that was never delivered', async () => {
    const id = await world.addInvitation();
    expect(await world.store.find(id, 'email')).toBeNull();
  });

  it('keeps one row per invitation and channel, counting attempts', async () => {
    const id = await world.addInvitation();
    await world.store.record(id, 'email', { status: 'failed', error: 'brevo 500' });
    expect(await world.store.find(id, 'email')).toEqual({
      invitationId: id,
      channel: 'email',
      status: 'failed',
      error: 'brevo 500',
      attempts: 1,
    });
    await world.store.record(id, 'email', { status: 'sent', providerMessageId: '<m1@brevo>' });
    expect(await world.store.find(id, 'email')).toEqual({
      invitationId: id,
      channel: 'email',
      status: 'sent',
      providerMessageId: '<m1@brevo>',
      attempts: 2,
    });
  });

  it('keeps the email and agent channels apart', async () => {
    const id = await world.addInvitation();
    await world.store.record(id, 'agent', { status: 'queued' });
    expect(await world.store.find(id, 'email')).toBeNull();
    expect(await world.store.find(id, 'agent')).toMatchObject({ status: 'queued', attempts: 1 });
  });
}
