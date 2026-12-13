import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { journey } from '@/app/demo/meetings/journey';
import { Evidence } from '@/app/demo/meetings/progress';

afterEach(cleanup);

const at = '2026-12-13T14:00:00Z';
const onboarding = ['guide', 'mcp', 'profile', 'matching'].map((kind) => ({
  at,
  actor: kind === 'matching' ? 'dege' : 'agent:Alex',
  title: kind === 'mcp' ? 'MCP introduce_person' : '',
  kind,
}));
const options = { names: ['Alex', 'James'] };
const venue = { at, actor: 'dege', kind: 'venue' };

it('starts Activity at group formation even when onboarding and host events share its time', () => {
  const steps = journey(
    [
      ...onboarding,
      { at, actor: 'dege', kind: 'group' },
      venue,
      { at: '2026-12-13T14:01:00Z', actor: 'dege', kind: 'signal' },
    ],
    options,
  );
  render(<Evidence steps={steps} select={() => {}} />);
  fireEvent.click(screen.getByText('Details'));
  const rows = [...screen.getByRole('region').querySelectorAll('time')];
  expect(rows).toHaveLength(3);
  expect(rows[0]?.parentElement?.textContent).toContain('Invitation signal');
  expect(rows[1]?.parentElement?.textContent).toContain('asked the host');
  expect(rows[2]?.parentElement?.textContent).toContain('Group formed');
  expect(steps.find((s) => s.id === 'profile')?.facts).toHaveLength(3);
});

it('hides onboarding without a group and keeps any recorded host activity', () => {
  const view = (events: Parameters<typeof journey>[0]) => (
    <Evidence steps={journey(events, options)} select={() => {}} />
  );
  const { rerender } = render(view(onboarding));
  expect(screen.getByText('No events recorded yet.')).toBeTruthy();
  rerender(view([...onboarding, venue]));
  expect(screen.getByRole('region').querySelectorAll('time')).toHaveLength(1);
  expect(screen.getByText(/asked the host/)).toBeTruthy();
});
