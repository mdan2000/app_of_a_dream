import { parseVenueFile } from '../../../src/modules/demo-data/venue-file';
import { shakers } from '../../../src/modules/demo/shakers';
import { expect, it } from 'vitest';
import { activeMeeting } from '../../../src/app/demo/meetings/feed';
import { graph } from '../../../src/app/demo/meetings/graph';
import { requestFor, tableName } from '../../../src/modules/demo/shakers';

function project(provider: boolean, office = true) {
  const events = [
    ['dege', 'group', 'Group formed: Alex, James, Laura', ''],
    ['dege', 'venue', 'Booking request', 'Simulated request'],
    ['venue', 'venue', 'Response', 'Simulated reply'],
    ['dege', 'provider_sent_initial', 'Sent', 'Verified request'],
    ['venue', 'provider_initial', 'Received', null],
  ].map(([actor, kind, title, body]) => ({
    actor,
    kind,
    title,
    body,
    at: '2026-12-13T10:00:00Z',
  }));
  return activeMeeting({
    run: { office, provider, runId: 'test123456', round: 0 },
    events,
  } as unknown as Parameters<typeof activeMeeting>[0]);
}
it('keeps test host mail separate from simulated venue activity', () => {
  expect(project(false)?.title).toBe(tableName);
  expect(project(false)?.mail?.map((e) => e.text)).toEqual([
    'Simulated request',
    'Simulated reply',
  ]);
  expect(project(true)?.mail?.map((e) => [e.fromHost, e.text])).toEqual([
    [false, 'Verified request'],
    [true, 'Reply received. Message text unavailable.'],
  ]);
  expect(project(false, false)?.mail).toEqual([]);
  expect(requestFor(6, 'Friday', false)).toContain('Shakers');
  expect(requestFor(4, '', true)).toContain('4 people instead of six');
});
it('loads the supplied network without inventing connections for Alex', () => {
  expect(graph().people).toHaveLength(200);
  expect(graph().edges).toHaveLength(415);
  for (const person of graph().people) {
    expect(person.onboarding).toMatchObject({
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      work: expect.stringMatching(/\S/),
      lookingFor: expect.stringMatching(/\S/),
      offers: expect.stringMatching(/\S/),
    });
  }
});
it('imports the office for the rehearsal', () => {
  expect(parseVenueFile([shakers])[0]).toMatchObject({
    name: 'Shakers',
    city: 'Madrid',
    pricePerPerson: 0,
  });
});
