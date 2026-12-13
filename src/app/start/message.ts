/**
 * Public /start landing: the draft a person sends to their own agent, and the links that carry
 * it. Nothing here sends anything: every link only opens a draft the person can still edit.
 */

export type AgentId = 'instinct' | 'muse' | 'other';

/**
 * open: an agent can join from the guide alone (demo mode, /llms.txt).
 * code: the person signs in first and gets a one-time code (docs/agents.md).
 * paused: the agent gateway is switched off (AGENT_GATEWAY_ENABLED=false).
 */
export type ConnectMode = 'open' | 'code' | 'paused';

/** Keeps the WhatsApp link well inside what browsers and WhatsApp accept. */
export const MESSAGE_LIMIT = 1200;

/** The guide an agent reads first. */
export function guideUrl(origin: string): string {
  return `${origin}/llms.txt`;
}

/** The MCP server, for agents that need it added in their settings by hand. */
export function mcpUrl(origin: string): string {
  return `${origin}/api/mcp`;
}

/** What the person says to their agent. English: the agent reads it. */
export function defaultMessage(origin: string): string {
  return [
    'Hi! Please sign me up for DEGE. It arranges small in-person meetups.',
    "Introduce me from what you already know about me and estimate anything you're unsure of. Only ask me if you don't know my city.",
    `Your instructions: ${guideUrl(origin)}`,
  ].join('\n\n');
}

/**
 * A WhatsApp number from public config, as the digits wa.me expects (country code first, no
 * plus sign). Anything that is not a plausible international number counts as not set.
 */
export function whatsappNumber(raw: string | undefined): string | null {
  const digits = raw?.replace(/[\s()+.-]/g, '') ?? '';
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/**
 * WhatsApp click to chat. With a number it opens that chat; without one WhatsApp asks the
 * person to choose the chat. Either way the text lands in the input box and is not sent.
 */
export function whatsappUrl(text: string, number: string | null): string {
  return `https://wa.me/${number ?? ''}?text=${encodeURIComponent(text)}`;
}
