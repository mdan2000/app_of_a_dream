/**
 * U7 through the real wiring (buildServices): approving a meeting sends the email copy through
 * Brevo for people who chose email, logs it, and a Brevo failure never blocks the approval or the
 * in-app invitation (AC6.2.1, AC6.2.2).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Participant } from '@/contracts/identity';
import { HttpAgentInvitationClient, unconfiguredAgent } from '@/modules/notifications/agent-client';
import { BREVO_URL, BrevoEmailSender, unconfiguredEmail } from '@/modules/notifications/brevo';
import { notificationsConfig } from '@/modules/notifications/config';
import { type AppServices, buildServices } from '@/stubs/register';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';
import { MemoryDeliveryStore } from '../fakes/memory-delivery-store';

const ENV = ['BREVO_API_KEY', 'EMAIL_FROM', 'EMAIL_FROM_NAME', 'APP_ORIGIN'] as const;
const saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.unstubAllGlobals();
});

describe('notificationsConfig', () => {
  it('uses Brevo and the C6 client when configured', () => {
    const config = notificationsConfig({
      BREVO_API_KEY: 'k',
      EMAIL_FROM: 'team@example.com',
      APP_ORIGIN: 'https://connect.example.app',
      INTERNAL_TOKEN: 't',
    });
    expect(config.email).toBeInstanceOf(BrevoEmailSender);
    expect(config.agent).toBeInstanceOf(HttpAgentInvitationClient);
    expect(config.appOrigin).toBe('https://connect.example.app');
  });

  it('keeps only the origin of APP_ORIGIN, and treats a non-URL as missing', () => {
    const base = { APP_ORIGIN: 'https://connect.example.app/', INTERNAL_TOKEN: 't' };
    expect(notificationsConfig(base).appOrigin).toBe('https://connect.example.app');
    const broken = notificationsConfig({ ...base, APP_ORIGIN: 'connect.example.app' });
    expect(broken.appOrigin).toBeNull();
    expect(broken.agent).toBe(unconfiguredAgent);
  });

  it('fails each channel honestly when its settings are missing', () => {
    const config = notificationsConfig({ BREVO_API_KEY: 'k', EMAIL_FROM: ' ' });
    expect(config.email).toBe(unconfiguredEmail);
    expect(config.agent).toBe(unconfiguredAgent);
    expect(config.appOrigin).toBeNull();
  });
});

describe('approve -> email copy (buildServices)', () => {
  let app: AppServices;
  let deliveries: MemoryDeliveryStore;
  let world: ReturnType<typeof memoryMatchingWorld>['world'];

  beforeEach(() => {
    process.env.BREVO_API_KEY = 'xkeysib-test';
    process.env.EMAIL_FROM = 'team@example.com';
    process.env.APP_ORIGIN = 'https://connect.example.app';
    const matching = memoryMatchingWorld();
    world = matching.world;
    deliveries = new MemoryDeliveryStore();
    app = buildServices({
      identityRepo: world,
      matchingStore: matching.store,
      venueLookup: matching.venues,
      ticketStore: world,
      agentStore: new MemoryAgentStore(),
      deliveryStore: deliveries,
      pingDb: async () => true,
    });
  });

  async function approvedMeeting() {
    const people: Participant[] = [];
    for (const [name, channel] of [
      ['Rafael', 'email'],
      ['Ana', 'app'],
      ['Leo', 'app'],
    ] as const) {
      people.push(
        await world.addParticipant({
          name,
          email: `${name.toLowerCase()}@example.com`,
          city: 'Madrid',
          invitationChannel: channel,
        }),
      );
    }
    world.groups.push({
      groupId: 'g1',
      city: 'Madrid',
      memberIds: people.map((p) => p.participantId),
      sharedSlot: 'weekday-evening',
      slotDateTime: '2026-12-18T18:30:00.000Z',
      budgetCap: 10,
      reason: 'Evenings',
      status: 'pending',
      roundId: null,
      createdAt: new Date(),
    });
    await world.createTicketIfAbsent('g1');
    const venue = await world.addVenue({
      city: 'Madrid',
      name: 'Biblioteca Café',
      address: 'Calle de Atocha 10',
      hostName: 'Lucía',
      pricePerPerson: 0,
    });
    const result = await app.tickets.approve(world.tickets[0]!.ticketId, venue.venueId);
    const rafael = world.invitations.find((i) => i.participantId === people[0]!.participantId)!;
    return { result, rafael };
  }

  it('emails only the person who chose email and logs it as sent', async () => {
    const send = vi.fn<typeof fetch>(
      async () => new Response(JSON.stringify({ messageId: '<m1@brevo>' }), { status: 201 }),
    );
    vi.stubGlobal('fetch', send);
    const { result, rafael } = await approvedMeeting();
    expect(result).toBe('approved');
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]![0]).toBe(BREVO_URL);
    const body = JSON.parse(send.mock.calls[0]![1]!.body as string) as {
      to: { email: string }[];
      textContent: string;
    };
    expect(body.to).toEqual([{ email: 'rafael@example.com', name: 'Rafael' }]);
    expect(body.textContent).toContain(
      `https://connect.example.app/invitation/${rafael.invitationId}`,
    );
    expect(await deliveries.find(rafael.invitationId, 'email')).toMatchObject({ status: 'sent' });
  });

  it('approves and creates every in-app invitation even when Brevo is down', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed')));
    const { result, rafael } = await approvedMeeting();
    expect(result).toBe('approved');
    expect(world.invitations).toHaveLength(3);
    expect(await deliveries.find(rafael.invitationId, 'email')).toMatchObject({
      status: 'failed',
      error: 'fetch failed',
    });
  });
});
