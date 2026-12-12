import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import { ChatPanel } from '@/components/profile-chat/chat-panel';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
function mount(
  props: Partial<React.ComponentProps<typeof ChatPanel>> = {},
  lang: 'en' | 'es' = 'en',
) {
  render(
    <I18nProvider initialLang={lang}>
      <ChatPanel initialDone={0} initialComplete={false} initialOutOfArea={false} {...props} />
    </I18nProvider>,
  );
}
const type = (text: string) => {
  fireEvent.change(screen.getByLabelText(/your message|tu mensaje/i), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: /send|enviar/i }));
};

it('greets first, shows typing at once, then the reply and progress', async () => {
  let resolve!: (v: unknown) => void;
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise((r) => (resolve = r))),
  );
  mount();
  expect(screen.getByRole('log').textContent).toMatch(/interested|looking for/i);
  type('I like chess');
  expect(screen.getByText('I like chess')).toBeTruthy();
  expect(screen.getByTestId('typing')).toBeTruthy();
  resolve(ok({ reply: 'Nice! Which city?', progress: { done: 1, of: 5 }, complete: false }));
  expect(await screen.findByText('Nice! Which city?')).toBeTruthy();
  expect(screen.queryByTestId('typing')).toBeNull();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
});
it('keeps the conversation on failure and resends the same message on retry', async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 504, json: async () => ({}) })
    .mockResolvedValueOnce(ok({ reply: 'Got it', progress: { done: 1, of: 5 }, complete: false }));
  vi.stubGlobal('fetch', send);
  mount();
  type('Madrid');
  expect((await screen.findByRole('alert')).textContent).toContain(
    'I lost the connection. Your answers are saved. Try again.',
  );
  expect(screen.getAllByText('Madrid')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: /try again/i }));
  expect(await screen.findByText('Got it')).toBeTruthy();
  expect(screen.getAllByText('Madrid')).toHaveLength(1);
  expect(JSON.parse(send.mock.calls[1]![1].body)).toEqual({ text: 'Madrid' });
  expect(screen.queryByRole('alert')).toBeNull();
});
it('treats a network error like a failure', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  mount();
  type('hi');
  expect(await screen.findByRole('alert')).toBeTruthy();
});
it('offers the way to My profile when complete and shows the out-of-area note', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        ok({ reply: 'All set!', progress: { done: 5, of: 5 }, complete: true, outOfArea: true }),
      ),
  );
  mount({ initialDone: 4 });
  type('Paris');
  const link = await screen.findByRole('link', { name: 'See what I learned' });
  expect(link.getAttribute('href')).toBe('/me/profile');
  expect(
    screen.getByText(/only in Madrid, Barcelona, Valencia and Sevilla|runs in Madrid/i),
  ).toBeTruthy();
});
it('Enter sends, Shift+Enter does not; Spanish copy', async () => {
  const send = vi
    .fn()
    .mockResolvedValue(ok({ reply: 'Vale', progress: { done: 1, of: 5 }, complete: false }));
  vi.stubGlobal('fetch', send);
  mount({}, 'es');
  const box = screen.getByLabelText('Tu mensaje');
  fireEvent.change(box, { target: { value: 'hola' } });
  fireEvent.keyDown(box, { key: 'Enter', shiftKey: true });
  expect(send).not.toHaveBeenCalled();
  fireEvent.keyDown(box, { key: 'Enter' });
  await waitFor(() => expect(send).toHaveBeenCalledOnce());
  expect(screen.getByText('Perfil 1 de 5')).toBeTruthy();
});
it('on resume with saved progress, greets back and shows complete state', () => {
  mount({ initialDone: 5, initialComplete: true });
  expect(screen.getByRole('link', { name: 'See what I learned' })).toBeTruthy();
});

it('restores a saved exchange without duplicating the unsupported city notice', () => {
  const note =
    'La demo solo funciona en Madrid, Barcelona, Valencia y Sevilla por ahora. Tu perfil está guardado.';
  mount(
    {
      initialDone: 1,
      initialOutOfArea: true,
      initialHistory: [
        { role: 'user', text: 'Granada' },
        { role: 'agent', text: '¿Qué buscas? ' + note },
      ],
    },
    'es',
  );
  expect(screen.getByText('Granada')).toBeTruthy();
  expect(screen.getByText('¿Qué buscas?')).toBeTruthy();
  expect(screen.getAllByText(/La demo solo funciona/)).toHaveLength(1);
});
