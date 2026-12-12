/**
 * C10 S2 `agentOptions` slot — owned by U6: Connect Muse and Connect Dots cards, hidden when
 * AGENT_GATEWAY_ENABLED=false so S2 shows only "Talk to our agent" (FR3.6, AC2.3.1/2).
 * Reads the switch on the server; the cards themselves are a client component.
 */
import { agentGatewayEnabled } from '@/modules/agent-gateway/config';
import { AgentOptionCards } from './agent-option-cards';

export function AgentOptions() {
  return agentGatewayEnabled() ? <AgentOptionCards /> : null;
}
