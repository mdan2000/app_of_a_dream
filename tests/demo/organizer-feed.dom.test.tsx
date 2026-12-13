import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Explorer } from '@/app/demo/meetings/explorer';

vi.mock('@/app/demo/meetings/network', () => ({ Network: () => null }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('refreshes an open host thread through clarification, retry, withdrawals and confirmation', async () => {
  vi.useFakeTimers();
  const events: object[] = [];
  function add(actor: string, kind: string, title = '', body = '') {
    events.push({
      actor,
      kind,
      title,
      body,
      at: new Date(1800000000000 + events.length * 1000).toISOString(),
    });
  }
  const run = { runId: 'fixture', office: true, provider: true, round: 0, step: 'venue_reply' };
  const poll = vi.fn(async () => Response.json({ run, events }));
  vi.stubGlobal('fetch', poll);
  const names = ['Alex', 'Marta', 'Sofía', 'Diego', 'James', 'Laura'];
  add('agent:Alex', 'profile', '', 'City: Madrid');
  add('dege', 'group', 'Group formed: ' + names.join(', '));
  add('dege', 'venue', 'DEGE → Shakers · initial');
  const subject = 'Table confirmation for DEGE (ABCDEFGH)';
  add('dege', 'provider_sent_initial', subject, 'Room for six?');
  const advance = async () =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
  await act(async () => {
    render(<Explorer graph={{ people: [], edges: [] }} archive={[]} proposals={[]} host="" />);
  });
  fireEvent.click(screen.getByText('View host thread'));
  expect(screen.getByText(subject)).toBeTruthy();
  expect(screen.getByText('Room for six?')).toBeTruthy();
  add('venue', 'host_message', 'Host reply · initial', 'Which date?');
  add('dege', 'wait');
  await advance();
  expect(screen.getByText('Which date?')).toBeTruthy();
  expect(screen.getByText(/Waiting for host clarification/)).toBeTruthy();
  poll.mockRejectedValueOnce(new Error('offline'));
  await advance();
  expect(screen.getByText(/Offline/)).toBeTruthy();
  add('venue', 'host_message', 'Host reply · initial', 'Six works.');
  add('venue', 'provider_initial', '', 'Six works.');
  for (const name of ['Sofía', 'Marta']) {
    add('agent:' + name, 'no');
    add('dege', 'update');
    run.round++;
  }
  for (const name of ['Alex', 'Diego', 'James', 'Laura']) add('agent:' + name, 'yes');
  run.step = 'confirmed';
  add('dege', 'venue', 'DEGE → Shakers · final');
  add('dege', 'provider_sent_final', subject, 'Four now?');
  await advance();
  expect(screen.queryByText(/Offline/)).toBeNull();
  expect(screen.getAllByText('Six works.')).toHaveLength(1);
  expect(screen.getByText(/4 of 6 guests/)).toBeTruthy();
  expect(screen.getByText('Update · 4 guests')).toBeTruthy();
  const email = screen.getByRole('region', { name: 'Organizer email' });
  const status = () => email.querySelector('[role=status]')!;
  expect(status().textContent).toContain('Awaiting host confirmation for 4 guests');
  expect(status().textContent).toContain('Last confirmed · 6 guests at 09:00:06');
  add('venue', 'host_message', 'Host reply · final', 'Four confirmed.');
  await advance();
  expect(status().textContent).toContain('Processing host reply');
  expect(status().textContent).toContain('Last confirmed · 6 guests');
  add('venue', 'provider_final', 'Host confirmed 4 guests', 'Four confirmed.');
  add('dege', 'confirmed', 'Everyone left is in: Alex, Diego, James, Laura');
  run.step = 'done';
  await advance();
  expect(screen.getAllByText('Four confirmed.')).toHaveLength(1);
  expect(email.querySelectorAll('article')).toHaveLength(5);
  expect(screen.getByText('Final reply · 4 guests')).toBeTruthy();
  expect(status().textContent).toBe('Final confirmation · 4 guests at 09:00:18');
  expect(screen.getAllByText(subject)).toHaveLength(1);
  expect(screen.getByText(/Confirmed · .*4 of 6/)).toBeTruthy();
  expect(poll).toHaveBeenCalledTimes(6);
});
