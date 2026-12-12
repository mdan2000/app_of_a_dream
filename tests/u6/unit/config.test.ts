import { describe, expect, it } from 'vitest';
import { agentGatewayEnabled } from '@/modules/agent-gateway/config';

describe('AGENT_GATEWAY_ENABLED switch (FR3.6, US2.3)', () => {
  it('is on by default', () => {
    expect(agentGatewayEnabled({})).toBe(true);
    expect(agentGatewayEnabled({ AGENT_GATEWAY_ENABLED: '' })).toBe(true);
    expect(agentGatewayEnabled({ AGENT_GATEWAY_ENABLED: 'true' })).toBe(true);
  });

  it('"false" turns it off, whatever the case or spaces', () => {
    expect(agentGatewayEnabled({ AGENT_GATEWAY_ENABLED: 'false' })).toBe(false);
    expect(agentGatewayEnabled({ AGENT_GATEWAY_ENABLED: ' FALSE ' })).toBe(false);
  });

  it('reads process.env when no env is given', () => {
    process.env.AGENT_GATEWAY_ENABLED = 'false';
    expect(agentGatewayEnabled()).toBe(false);
    delete process.env.AGENT_GATEWAY_ENABLED;
    expect(agentGatewayEnabled()).toBe(true);
  });
});
