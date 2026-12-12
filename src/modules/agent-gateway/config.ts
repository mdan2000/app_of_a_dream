/**
 * FR3.6 / US2.3 cut-off switch. AGENT_GATEWAY_ENABLED is on by default; "false" turns the Muse/Dots
 * option off: S2 hides the cards, the MCP agent tools are not registered and the web routes 404.
 */
type Env = Record<string, string | undefined>;

/** The C7 tools that the switch turns off (`health` always stays). */
export const AGENT_TOOLS = ['introduce_person', 'answer_questions', 'get_updates'] as const;

export const SWITCHED_OFF_MESSAGE = 'This service is switched off.';

export function agentGatewayEnabled(env: Env = process.env): boolean {
  return env.AGENT_GATEWAY_ENABLED?.trim().toLowerCase() !== 'false';
}
