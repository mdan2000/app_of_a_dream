/**
 * My-meetings plan steps 1-2: a venue's own place link (venue.map_url) is used everywhere a map
 * link is shown: S6, the S5 list, the .ics URL field and what agents get. Without one, the
 * Google Maps search link stays.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { NotificationsPort } from '@/contracts/notifications';
import { resetBus } from '@/lib/events';
import { invitationIcs, mapUrl } from '@/modules/meetings/calendar';
import { MeetingsService } from '@/modules/meetings/service';
import { MemoryWorld } from '../../u1/fakes/memory-world';
import { FRIDAY } from '../../u3/factories';

const PLACE = 'https://maps.app.goo.gl/abc123';
const SEARCH =
  'https://www.google.com/maps/search/?api=1&query=Biblioteca%2C%20Atocha%2010%2C%20Madrid';

describe('mapUrl', () => {
  const place = { venueName: 'Biblioteca', address: 'Atocha 10', city: 'Madrid' };

  it("returns the venue's own place link when it has one", () => {
    expect(mapUrl({ ...place, venueMapUrl: PLACE })).toBe(PLACE);
  });

  it('falls back to the search link without one', () => {
    expect(mapUrl(place)).toBe(SEARCH);
    expect(mapUrl({ ...place, venueMapUrl: null })).toBe(SEARCH);
    expect(mapUrl({ ...place, venueMapUrl: '' })).toBe(SEARCH);
  });

  it('never uses a stored link that is not https (falls back to the search link)', () => {
    expect(mapUrl({ ...place, venueMapUrl: 'javascript:alert(1)' })).toBe(SEARCH);
    expect(mapUrl({ ...place, venueMapUrl: 'http://maps.example.com/x' })).toBe(SEARCH);
    expect(mapUrl({ ...place, venueMapUrl: 'not a url' })).toBe(SEARCH);
  });
});

describe('.ics URL field', () => {
  const base = {
    invitationId: 'inv1',
    slotDateTime: '2026-12-15T18:30:00.000Z',
    venueName: 'Biblioteca',
    address: 'Atocha 10',
    city: 'Madrid',
    hostName: 'Lucía',
    reason: 'r',
    cancelled: false,
  };

  it('carries the place link as URL', () => {
    const lines = invitationIcs({ ...base, mapUrl: PLACE }, FRIDAY).split('\r\n');
    expect(lines).toContain(`URL:${PLACE}`);
    expect(lines.indexOf(`URL:${PLACE}`)).toBeLessThan(lines.indexOf('END:VEVENT'));
  });

  it('has no URL line without a link, and a line break can never end up in it', () => {
    expect(invitationIcs(base, FRIDAY)).not.toContain('URL:');
    const ics = invitationIcs({ ...base, mapUrl: `${PLACE}\r\nSTATUS:CANCELLED` }, FRIDAY);
    expect(ics.split('\r\n').filter((l) => l.startsWith('STATUS:'))).toEqual(['STATUS:CONFIRMED']);
  });
});

describe('MeetingsService', () => {
  let world: MemoryWorld;
  let service: MeetingsService;
  let sent: Array<Parameters<NotificationsPort['deliverInvitation']>[0]>;

  async function approvedAt(venueMapUrl?: string) {
    const members = await Promise.all(
      [0, 1, 2].map((i) =>
        world.addParticipant({
          name: `P${i}`,
          email: `p${i}-${world.participants.size}@example.com`,
          city: 'Madrid',
          invitationChannel: 'agent',
        }),
      ),
    );
    const venue = await world.addVenue({
      city: 'Madrid',
      name: 'Biblioteca',
      address: 'Atocha 10',
      hostName: 'Lucía',
      pricePerPerson: 0,
      ...(venueMapUrl ? { mapUrl: venueMapUrl } : {}),
    });
    world.groups.push({
      groupId: 'g1',
      city: 'Madrid',
      memberIds: members.map((m) => m.participantId),
      sharedSlot: 'weekday-evening',
      slotDateTime: '2026-12-15T18:30:00.000Z',
      budgetCap: 10,
      reason: 'You share evenings',
      status: 'pending',
      roundId: null,
      createdAt: new Date(),
    });
    await world.createTicketIfAbsent('g1');
    const [ticket] = await service.listPending();
    await service.approve(ticket!.ticketId, venue.venueId);
    return world.invitations[0]!.invitationId;
  }

  beforeEach(() => {
    resetBus();
    world = new MemoryWorld();
    sent = [];
    service = new MeetingsService({
      store: world,
      identity: { getParticipant: async (id) => world.participants.get(id)! },
      notifications: {
        deliverInvitation: async (input) => {
          sent.push(input);
          return { status: 'queued' };
        },
      },
      now: () => FRIDAY,
    });
  });

  it('S6 and the .ics file use the place link', async () => {
    const id = await approvedAt(PLACE);
    const view = await service.getInvitation(id);
    expect(view.mapUrl).toBe(PLACE);
    expect(service.calendarFile(view)).toContain(`URL:${PLACE}\r\n`);
  });

  it('S6 keeps the search link for a venue without one', async () => {
    const id = await approvedAt();
    const view = await service.getInvitation(id);
    expect(view.mapUrl).toBe(SEARCH);
    expect(service.calendarFile(view)).toContain(`URL:${SEARCH}\r\n`);
  });

  it('what agents get carries the map link (additive mapUrl, C5 content)', async () => {
    await approvedAt(PLACE);
    expect(sent).toHaveLength(3);
    expect(sent[0]!.content).toEqual({
      dateTime: '2026-12-15T18:30:00.000Z',
      venueName: 'Biblioteca',
      address: 'Atocha 10',
      hostName: 'Lucía',
      mapUrl: PLACE,
    });
  });
});
