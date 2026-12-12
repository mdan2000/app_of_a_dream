import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectAgent } from '@/components/connect-agent';
import { I18nProvider } from '@/components/i18n-provider';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const LINK = { linkCode: 'ABCD-EFGH', mcpUrl: 'https://connect.example/api/mcp' };

function respond(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

/** Scripted /api/agent-link: POST gives the code, GET gives the statuses in turn. */
function scriptFetch(statuses: Array<string | Record<string, unknown>>, postOk = true) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      return postOk ? respond(LINK) : respond({ error: 'internal' }, 500);
    }
    const next = statuses.length > 1 ? statuses.shift() : statuses[0];
    return respond(typeof next === 'string' ? { status: next } : next);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderS4(
  props: Partial<React.ComponentProps<typeof ConnectAgent>> = {},
  lang: 'en' | 'es' = 'en',
) {
  const onConnected = vi.fn();
  render(
    <I18nProvider initialLang={lang}>
      <ConnectAgent
        agentType="muse"
        pollMs={10}
        connectedDelayMs={10}
        onConnected={onConnected}
        {...props}
      />
    </I18nProvider>,
  );
  return onConnected;
}

describe('S4 Connect Muse / Dots (US2.2, FR3.1, FR3.4)', () => {
  beforeEach(() => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn(() => Promise.resolve()) } });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows one ready message to copy into the agent (AC2.2.1)', async () => {
    const fetchMock = scriptFetch(['waiting']);
    renderS4();
    const message = (await screen.findByTestId('agent-message')) as HTMLTextAreaElement;
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/agent-link',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ agentType: 'muse' }) }),
    );
    expect(message.readOnly).toBe(true);
    // The message carries everything the agent needs: the address and the code.
    expect(message.value).toContain(LINK.mcpUrl);
    expect(message.value).toContain('ABCD-EFGH');
    expect(message.value).toMatch(/don't ask me/i);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Connect Muse');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText(/Paste it into a chat with Muse/)).toBeTruthy();
    // The person's steps say nothing technical; only the agent's message names the server.
    for (const step of screen.getAllByRole('listitem')) {
      expect(step.textContent).not.toMatch(/MCP|server|connector/i);
    }
    const fallback = screen.getByTestId('connect-agent-fallback');
    expect(fallback.getAttribute('href')).toBe('/chat');
    expect(fallback.textContent).toBe('Talk to our agent instead');
  });

  it('copies the whole message with one button and says Copied', async () => {
    scriptFetch(['waiting']);
    renderS4();
    const message = (await screen.findByTestId('agent-message')) as HTMLTextAreaElement;
    fireEvent.click(screen.getByTestId('agent-copy-message'));
    await waitFor(() =>
      expect(screen.getByTestId('agent-copy-message').textContent).toBe('Copied'),
    );
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(message.value);
  });

  it('keeps the address and code under "Set it up by hand" for agents that need it', async () => {
    scriptFetch(['waiting']);
    renderS4();
    await screen.findByTestId('agent-message');
    expect(screen.getByText('Set it up by hand').closest('details')).toBeTruthy();
    expect((screen.getByTestId('agent-mcp-url') as HTMLInputElement).value).toBe(LINK.mcpUrl);
    expect(screen.getByTestId('agent-link-code').textContent).toBe('ABCD-EFGH');
  });

  it('the live status line waits, then says Connected and opens S5 (AC2.2.3)', async () => {
    scriptFetch(['waiting', 'waiting', 'connected']);
    const onConnected = renderS4();
    const status = await screen.findByTestId('agent-link-status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toBe('Waiting for your agent...');
    await waitFor(() =>
      expect(status.textContent).toBe('Connected. Your agent shared your profile.'),
    );
    await waitFor(() => expect(onConnected).toHaveBeenCalledTimes(1));
  });

  it('says some details were estimated when the platform filled defaults', async () => {
    scriptFetch(['waiting', { status: 'connected', estimatedFields: ['budgetMax'] }]);
    const onConnected = renderS4();
    const note = await screen.findByTestId('agent-link-estimated');
    expect(note.textContent).toBe(
      'Some details were estimated. You can check them on your profile.',
    );
    expect(screen.getByTestId('agent-link-status').textContent).toBe(
      'Connected. Your agent shared your profile.',
    );
    await waitFor(() => expect(onConnected).toHaveBeenCalledTimes(1));
  });

  it('says nothing about estimates when none were made', async () => {
    scriptFetch(['connected']);
    const onConnected = renderS4();
    await waitFor(() => expect(onConnected).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('agent-link-estimated')).toBeNull();
  });

  it('says it in Spanish too', async () => {
    scriptFetch([{ status: 'connected', estimatedFields: ['freeSlots'] }]);
    renderS4({}, 'es');
    expect((await screen.findByTestId('agent-link-estimated')).textContent).toBe(
      'Algunos datos son estimados. Puedes revisarlos en tu perfil.',
    );
  });

  it('opens S5 with the app router by default', async () => {
    scriptFetch(['connected']);
    render(
      <I18nProvider initialLang="en">
        <ConnectAgent agentType="muse" pollMs={10} connectedDelayMs={10} />
      </I18nProvider>,
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith('/me'));
  });

  it('shows an error with Try again when the code cannot be created', async () => {
    const fetchMock = scriptFetch(['waiting'], false);
    renderS4();
    const retry = await screen.findByTestId('agent-link-retry');
    expect(screen.getByRole('alert').textContent).toBe('Something went wrong. Try again.');
    fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
      init?.method === 'POST' ? respond(LINK) : respond({ status: 'waiting' }),
    );
    await act(async () => {
      fireEvent.click(retry);
    });
    await waitFor(() =>
      expect(screen.getByTestId('agent-link-code').textContent).toBe('ABCD-EFGH'),
    );
  });

  it('is translated to Spanish', async () => {
    scriptFetch(['waiting']);
    renderS4({ agentType: 'dots' }, 'es');
    await screen.findByTestId('agent-link-code');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Conectar Dots');
    expect(screen.getByTestId('agent-link-status').textContent).toBe('Esperando a tu agente...');
    expect(screen.getByTestId('connect-agent-fallback').textContent).toBe(
      'Hablar con nuestro agente',
    );
  });
});
