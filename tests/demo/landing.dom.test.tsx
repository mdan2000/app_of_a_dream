import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '@/app/traced/route';

vi.mock('@/modules/demo/join', () => ({ looksLikeAgent: () => false }));
vi.mock('@/modules/demo/store', () => ({
  latestRun: async () => ({ runId: 'private-run', step: 'await_profile', data: {} }),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('keeps the team and anonymous landing generic and hands off exactly the edited text', async () => {
  vi.useFakeTimers();
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('DEMO_MODE', 'true');
  vi.stubEnv('LOCAL_REHEARSAL', 'true');
  vi.stubEnv('LLM_MODE', 'fake');
  vi.stubEnv('DEMO_CONTROL_KEY', 'private-team-key');
  const read = async (cookie: string) => {
    const response = await GET(
      new Request('http://localhost:3055/traced', {
        headers: { host: 'localhost:3055', cookie },
      }),
    );
    expect(response.status).toBe(200);
    return response.text();
  };
  const html = await read('demo_key=private-team-key');
  expect(html).toBe(await read(''));
  const js = readFileSync('public/dege/traced/landing.js', 'utf8');
  expect(html + js).not.toMatch(
    /alex|setup|data-brief|data-signup|\?run=|private-run|private-team-key|rehearsal/i,
  );
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn() }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
    },
  );
  const writeText = vi.fn();
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  new Function(js)();
  const editor = document.querySelector('textarea')!;
  const link = document.querySelector<HTMLAnchorElement>('#open-chat')!;
  for (const [index, prefix] of ['Instinct, can', 'Muse, can', 'Can'].entries()) {
    document.querySelectorAll<HTMLButtonElement>('.choices button')[index]!.click();
    expect(editor.value.startsWith(prefix)).toBe(true);
    editor.value += ' & more? # ¡sí!';
    editor.dispatchEvent(new Event('input'));
    if (index === 2) {
      expect(link.hidden).toBe(true);
      expect(link.hasAttribute('href')).toBe(false);
    } else {
      expect(new URL(link.href).searchParams.get('text')).toBe(editor.value);
    }
    document.querySelector<HTMLButtonElement>('#copy')!.click();
    expect(writeText).toHaveBeenLastCalledWith(editor.value);
  }
});
