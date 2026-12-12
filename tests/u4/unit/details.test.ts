/**
 * Meetings plan step 1: S6 details — why we matched you, price per person, map link, 2 hours and
 * an "Add to calendar" file only the invited participant can download.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POST as signInParticipant } from '@/app/api/auth/participant/route';
import { GET as calendarRoute } from '@/app/api/invitations/[id]/calendar.ics/route';
import { MEETING_DURATION_MIN } from '@/lib/meeting-time';
import { FakeLlm } from '@/lib/llm/fake';
import { invitationIcs, mapUrl } from '@/modules/meetings/calendar';
import { buildServices, useServices, type AppServices } from '@/stubs/register';
import { memoryMatchingWorld } from '../../u3/fakes/memory-matching-world';
import { FRIDAY } from '../../u3/factories';
import { MemoryAgentStore } from '../../u6/fakes/memory-agent-store';

const origin = 'http://localhost:3100';
let app: AppServices;
let world: ReturnType<typeof memoryMatchingWorld>['world'];

const call = (path: string, cookie?: string) =>
  new Request(origin + path, {
    method: path.startsWith('/api/auth') ? 'POST' : 'GET',
    headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: undefined,
  });

async function member(name: string) {
  const res = await signInParticipant(
    new Request(origin + '/api/auth/participant', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ name, email: `${name}@example.com` }),
    }),
  );
  const { participantId } = (await res.json()) as { participantId: string };
  return { id: participantId, cookie: res.headers.get('set-cookie')!.split(';')[0]! };
}

async function meeting(n: number) {
  const members = await Promise.all(Array.from({ length: n }, (_, i) => member(`d${i}`)));
  const venue = await world.addVenue({
    city: 'Madrid',
    name: 'Biblioteca Café',
    address: 'Calle de Atocha 10',
    hostName: 'Lucía',
    pricePerPerson: 8,
  });
  world.groups.push({
    groupId: 'g1',
    city: 'Madrid',
    memberIds: members.map((m) => m.id),
    sharedSlot: 'weekday-evening',
    slotDateTime: '2026-12-15T18:30:00.000Z',
    budgetCap: 10,
    reason: 'You all want to talk about design.',
    status: 'pending',
    roundId: null,
    createdAt: new Date(),
  });
  await world.createTicketIfAbsent('g1');
  const [ticket] = await app.tickets.listPending();
  await app.tickets.approve(ticket!.ticketId, venue.venueId);
  return members.map((m) => ({
    ...m,
    invitationId: world.invitations.find((i) => i.participantId === m.id)!.invitationId,
  }));
}

beforeEach(() => {
  const matching = memoryMatchingWorld();
  world = matching.world;
  app = buildServices(
    {
      identityRepo: world,
      matchingStore: matching.store,
      venueLookup: matching.venues,
      ticketStore: world,
      agentStore: new MemoryAgentStore(),
      llm: new FakeLlm(),
      pingDb: async () => true,
    },
    () => FRIDAY,
  );
  useServices(app);
});
afterEach(() => useServices(null));

describe('S6 details in the invitation view', () => {
  it('adds the reason, the price per person, a map link and the 2-hour length', async () => {
    const [a] = await meeting(3);
    const view = await app.tickets.getInvitation(a!.invitationId);
    expect(view).toMatchObject({
      reason: 'You all want to talk about design.',
      pricePerPerson: 8,
      durationMin: 120,
      mapUrl:
        'https://www.google.com/maps/search/?api=1&query=Biblioteca%20Caf%C3%A9%2C%20Calle%20de%20Atocha%2010%2C%20Madrid',
    });
    expect(MEETING_DURATION_MIN).toBe(120);
  });

  it('builds the map link from the venue name, address and city', () => {
    expect(mapUrl({ venueName: 'A & B', address: 'Calle 1', city: 'Sevilla' })).toBe(
      'https://www.google.com/maps/search/?api=1&query=A%20%26%20B%2C%20Calle%201%2C%20Sevilla',
    );
  });
});

describe('Add to calendar (.ics)', () => {
  const base = {
    invitationId: 'inv1',
    slotDateTime: '2026-12-15T18:30:00.000Z',
    venueName: 'Biblioteca Café',
    address: 'Calle de Atocha 10, 2º',
    city: 'Madrid' as const,
    hostName: 'Lucía',
    reason: 'Design; branding\nand more',
    cancelled: false,
  };

  it('is one VEVENT of 2 hours at the venue, with special characters escaped', () => {
    const ics = invitationIcs(base, new Date('2026-12-11T10:00:00Z'));
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines).toContain('UID:inv1@connect');
    expect(lines).toContain('DTSTAMP:20261211T100000Z');
    expect(lines).toContain('DTSTART:20261215T183000Z');
    expect(lines).toContain('DTEND:20261215T203000Z');
    expect(lines).toContain('LOCATION:Biblioteca Café\\, Calle de Atocha 10\\, 2º\\, Madrid');
    expect(lines).toContain('DESCRIPTION:Host: Lucía\\nDesign\\; branding\\nand more');
    expect(lines).toContain('STATUS:CONFIRMED');
    expect(lines.at(-2)).toBe('END:VCALENDAR');
    expect(ics.endsWith('\r\n')).toBe(true);
  });

  it('marks a cancelled meeting as cancelled', () => {
    expect(invitationIcs({ ...base, cancelled: true }, new Date())).toContain('STATUS:CANCELLED');
    // Whoever left or was removed gets a cancelled event too, so their calendar drops it.
    expect(invitationIcs({ ...base, response: 'no' }, new Date())).toContain('STATUS:CANCELLED');
    expect(invitationIcs({ ...base, removed: true }, new Date())).toContain('STATUS:CANCELLED');
    expect(invitationIcs({ ...base, response: 'yes' }, new Date())).toContain('STATUS:CONFIRMED');
  });

  it('serves the file to the invited participant only; anyone else gets 404', async () => {
    const [a, b] = await meeting(3);
    const get = (id: string, cookie?: string) =>
      calendarRoute(call(`/api/invitations/${id}/calendar.ics`, cookie), {
        params: Promise.resolve({ id }),
      });
    const res = await get(a!.invitationId, a!.cookie);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="meeting.ics"');
    const body = await res.text();
    expect(body).toContain('DTSTART:20261215T183000Z');
    expect(body).toContain(`UID:${a!.invitationId}@connect`);
    expect((await get(a!.invitationId, b!.cookie)).status).toBe(404);
    expect((await get('missing', a!.cookie)).status).toBe(404);
    expect((await get(a!.invitationId)).status).toBe(401);
  });
});
