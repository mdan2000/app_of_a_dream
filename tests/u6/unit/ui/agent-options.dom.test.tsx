import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '@/components/i18n-provider';
import { AgentOptions } from '@/slots/connect/agent-options';
import { OurAgentOption } from '@/slots/connect/our-agent-option';

function renderS2(lang: 'en' | 'es' = 'en') {
  render(
    <I18nProvider initialLang={lang}>
      <AgentOptions />
      <OurAgentOption />
    </I18nProvider>,
  );
}

describe('S2 agentOptions slot (US2.3, C10)', () => {
  afterEach(() => {
    cleanup();
    delete process.env.AGENT_GATEWAY_ENABLED;
  });

  it('switch on: shows Connect Muse, Connect Dots and Talk to our agent (AC2.3.2)', () => {
    renderS2();
    const muse = screen.getByTestId('connect-muse');
    const dots = screen.getByTestId('connect-dots');
    expect(muse.textContent).toContain('Connect Muse');
    expect(dots.textContent).toContain('Connect Dots');
    expect(muse.getAttribute('href')).toBe('/connect/agent?agent=muse');
    expect(dots.getAttribute('href')).toBe('/connect/agent?agent=dots');
    expect(screen.getByTestId('connect-our-agent').textContent).toBe('Talk to our agent');
  });

  it('switch off: only "Talk to our agent" is shown (AC2.3.1)', () => {
    process.env.AGENT_GATEWAY_ENABLED = 'false';
    renderS2();
    expect(screen.queryByTestId('connect-muse')).toBeNull();
    expect(screen.queryByTestId('connect-dots')).toBeNull();
    expect(screen.getByTestId('connect-our-agent')).toBeTruthy();
  });

  it('is translated to Spanish', () => {
    renderS2('es');
    expect(screen.getByTestId('connect-muse').textContent).toContain('Conectar Muse');
    expect(screen.getByTestId('connect-dots').textContent).toContain('Conectar Dots');
  });
});
