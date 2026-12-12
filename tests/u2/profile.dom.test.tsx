import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import { ChannelPicker } from '@/slots/me/channel';
import { ProfileSummary } from '@/slots/me/profile';
import { MemoryWorld } from '../u1/fakes/memory-world';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
async function mount(profileSource: 'chat' | 'muse' = 'chat') {
  const participant = await new MemoryWorld().addParticipant({
    name: 'Rafa',
    email: 'rafa@example.org',
    city: 'Madrid',
    profileSource,
  });
  render(
    <I18nProvider initialLang="en">
      <ProfileSummary participant={participant} />
      <ChannelPicker participant={participant} />
    </I18nProvider>,
  );
}
it('keeps the previous city on failure and sends just the changed field on retry', async () => {
  const send = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true });
  vi.stubGlobal('fetch', send);
  await mount();
  fireEvent.click(screen.getByRole('button', { name: /Edit Which city/ }));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Barcelona' } });
  fireEvent.click(screen.getByText('Save'));
  expect((await screen.findByRole('alert')).textContent).toContain("Couldn't save");
  expect(screen.getByText('Madrid', { selector: 'p' })).toBeTruthy();
  fireEvent.click(screen.getByText('Save'));
  expect(await screen.findByText('Saved')).toBeTruthy();
  expect(send).toHaveBeenLastCalledWith(
    '/api/me/profile',
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ city: 'Barcelona' }) }),
  );
  expect(refresh).toHaveBeenCalledOnce();
});
it.each(['chat', 'muse'] as const)('shows channels for a %s profile', async (source) => {
  await mount(source);
  fireEvent.click(screen.getByRole('button', { name: 'Edit Invitation channel' }));
  expect(screen.getByRole('option', { name: 'Email' })).toBeTruthy();
  expect(!!screen.queryByRole('option', { name: 'Through my agent' })).toBe(source === 'muse');
});
