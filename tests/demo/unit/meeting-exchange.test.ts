import { expect, it } from 'vitest';
import { correspondence, journey } from '../../../src/app/demo/meetings/journey';
import { exchanges, transcript } from '../../../src/app/demo/meetings/exchange';
const event = (actor: string, kind: string, title = '', body = '') => ({
  at: '2026-12-13T10:00:00Z',
  actor,
  kind,
  title,
  body,
});
const names = ['Alex', 'Sofía', 'Marta', 'James'];
const events = [
  event('agent:Alex', 'mcp', 'Alex’s agent → DEGE: MCP introduce_person'),
  event('agent:Alex', 'profile', '', 'City: Madrid\nInterests: Seed advice\nBudget: 20'),
  event('dege', 'group'),
  event(
    'dege',
    'email',
    'Simulated inbox: Invitation',
    'Hi Alex, I found a group.\nMap: http://private\nPrice: free',
  ),
  event(
    'email',
    'email',
    "DEGE emailed Sofía, Marta, James (their agents' inboxes)",
    'Hi Sofía, private sample',
  ),
  event('agent:Alex', 'yes', 'Accepted (answered over MCP)', 'private answer'),
  event('agent:Sofía', 'no', '', 'Deadline (scripted)'),
  event('agent:Marta', 'yes'),
  event('dege', 'update'),
  event('email', 'email', "DEGE emailed Marta, James (their agents' inboxes)"),
  event('agent:Marta', 'no', '', 'Sofía left (scripted)'),
  event('dege', 'update'),
  event('agent:Alex', 'check'),
  event('dege', 'updates', 'MCP · get_updates → invited'),
  event('agent:Alex', 'yes'),
  event('dege', 'confirmed'),
  event('dege', 'email', 'Simulated inbox: Final'),
];
it('keeps conversations separate across revisions and stops at withdrawal', () => {
  const t = exchanges(events, names);
  expect(t.Marta?.map((e) => [e.version, e.text])).toEqual([
    [1, 'Invitation · 4 guests'],
    [1, 'Accepted'],
    [2, 'Revised invitation · 3 guests'],
    [2, 'Declined'],
  ]);
  expect(t.Marta?.at(-1)?.detail).toContain('(scripted)');
  expect(t.Sofía).toHaveLength(2);
  expect(t.Alex?.at(-1)?.text).toBe('Final table · 2 guests');
  expect(t.Alex?.filter((e) => e.technical)).toHaveLength(1);
  expect(t.Alex?.filter((e) => e.text === 'Invitation read')).toHaveLength(1);
  expect(t.Alex?.[1]?.fields).toEqual([
    ['City', 'Madrid'],
    ['Looking for', 'Seed advice'],
  ]);
  expect(JSON.stringify(t)).not.toMatch(/private|Budget|http:/);
});
it('never reproduces email, profile, tool result or rationale text from an archive', () => {
  const t = exchanges(events, names, true);
  expect(JSON.stringify(t)).not.toMatch(
    /Madrid|private|Seed advice|scripted|introduce_person|invited/,
  );
  expect(t.Marta?.at(-1)?.text).toBe('Declined');
});

const six = [...names, 'Diego', 'Laura'];
const options = { names: six, provider: true };
const accept = (name: string) => event('agent:' + name, 'yes');
const others = ['James', 'Diego', 'Laura'].map(accept);
const pending = [
  event('agent:Alex', 'whatsapp', '', 'hidden request'),
  ...events.slice(0, 2),
  event('dege', 'group', 'Group formed: ' + six.join(', ')),
  event('dege', 'venue', '', 'draft'),
  event('dege', 'provider_sent_initial', '', 'Room for six?'),
  event('venue', 'provider_initial', '', 'Six works.'),
  event('venue', 'venue', '', 'stand-in'),
  event('dege', 'email', 'Simulated inbox: Invitation', 'Hi Alex, can you join?'),
  event('agent:Sofía', 'no', '', 'Deadline (scripted)'),
  accept('Marta'),
  ...others,
  event('agent:Alex', 'check'),
  event('dege', 'updates', 'MCP · get_updates → invited'),
  event('dege', 'updates', 'MCP · get_updates → invited'),
];
const agreed = [
  ...pending,
  accept('Alex'),
  event('dege', 'update'),
  event('agent:Marta', 'no', '', 'Sofía left (scripted)'),
  ...others,
  accept('Alex'),
  event('dege', 'update'),
  ...others,
  accept('Alex'),
];
const sent = [
  ...agreed,
  event('dege', 'venue', '', 'draft 2'),
  event('dege', 'provider_sent_final', '', 'Now four, same time?'),
];
const complete = [
  ...sent,
  event('venue', 'provider_final', '', 'Four confirmed.'),
  event('dege', 'confirmed'),
  event('venue', 'venue', '', 'stand-in'),
];

it('waits after Sofía declines and Marta accepts until Alex answers, even with repeated reads', () => {
  const steps = journey(pending, options);
  const current = steps.find((s) => s.state === 'now')!;
  expect(current.id).toBe('invite-1');
  expect(current.note).toContain('Waiting for Alex. Revised invitation not sent yet.');
  expect(current.facts.map((f) => f.text)).toContain('Marta accepted');
  expect(steps.some((s) => s.id === 'invite-2')).toBe(false);
  const entries = exchanges(pending, six).Alex!.filter((e) => !e.technical);
  const lines = transcript(entries, {
    name: 'Alex',
    agent: 'Instinct',
    alex: true,
    archived: false,
    status: 'Pending',
  });
  expect(lines.filter((l) => l.kind === 'receipt')).toHaveLength(1);
  expect(lines.at(-1)).toMatchObject({
    kind: 'waiting',
    text: 'Waiting for Alex to answer invitation 1',
  });
  expect(JSON.stringify(lines)).not.toMatch(
    /hidden request|Alex accepted|Budget|Requested an update/,
  );
});
it('requires fresh answers after both withdrawals and distinguishes host, group and private delivery', () => {
  expect(journey(agreed.slice(0, -1), options).find((s) => s.state === 'now')).toMatchObject({
    id: 'invite-3',
    note: 'Waiting for Alex',
  });
  const steps = journey(sent, options);
  expect(steps.filter((s) => s.id.startsWith('invite')).map((s) => s.label)).toEqual([
    'Invitation · 6',
    'Revised · 5',
    'Revised · 4',
  ]);
  expect(steps.find((s) => s.state === 'now')).toMatchObject({
    id: 'host-final',
    note: 'Group agreed · Waiting for the host',
  });
  expect(steps.at(-1)?.at).toBeUndefined();
  expect(journey(complete, options).at(-1)?.facts.at(-1)?.tone).toBe('wait');
  expect(
    journey([...complete, event('agent:Alex', 'after_confirmation', '', 'hidden')], options)
      .at(-1)
      ?.facts.map((f) => f.text),
  ).toContain('WhatsApp follow-up to Alex recorded');
});
it('keeps the headcount email and one final reply when their timestamps coincide', () => {
  const facts = journey(complete, options).flatMap((step) => step.facts.map((fact) => fact.text));
  expect(facts).toContain('Headcount update emailed to the test host');
  expect(facts.filter((text) => text.startsWith('Host replied'))).toEqual([
    'Host replied by email',
    'Host replied to the final headcount',
  ]);
});
it('uses exactly four provider excerpts without drafts or simulated stand-ins and suppresses sensitive data', () => {
  expect(correspondence(complete, options).map((m) => [m.text, m.fromHost, m.guests])).toEqual([
    ['Room for six?', false, 6],
    ['Six works.', true, 6],
    ['Now four, same time?', false, 4],
    ['Four confirmed.', true, 4],
  ]);
  expect(correspondence(complete, { ...options, archive: true }).every((m) => !m.text)).toBe(true);
  expect(
    correspondence([event('venue', 'provider_initial', '', 'mail@example.test')], options)[0]?.text,
  ).toBeNull();
  expect(
    correspondence(
      complete.filter((e) => !e.kind.startsWith('provider')),
      { names: six },
    ).map((m) => m.phase),
  ).toEqual(['initial', 'initial', 'final', 'final']);
});

it('keeps individual organizer messages during review without duplicating summary events', () => {
  const stream = [
    event('dege', 'group', 'Group formed: ' + six.join(', ')),
    event('dege', 'invitation', 'DEGE → Marta', 'Hi Marta, join us?\nMap: https://example.test'),
    event('agent:Marta', 'guest_message', '', 'Count me in'),
    event('email', 'email', "DEGE emailed Marta (their agents' inboxes)"),
  ];
  const pending = exchanges(stream, six).Marta!;
  expect(pending.map((e) => e.detail)).toEqual(['Hi Marta, join us?', 'Count me in']);
  const answered = exchanges([...stream, event('agent:Marta', 'yes', '', 'Count me in')], six);
  expect(answered.Marta?.map((e) => e.text)).toEqual(['Invitation · 6 guests', 'Accepted']);
  expect(
    journey([...stream, event('system', 'review', '', 'secret')], options).find(
      (s) => s.state === 'now',
    )?.note,
  ).toBe('Organizer paused for review');
});
