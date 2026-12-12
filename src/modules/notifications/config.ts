/**
 * U7 environment. Email needs BREVO_API_KEY and EMAIL_FROM (a sender verified in Brevo); agent
 * copies need APP_ORIGIN and INTERNAL_TOKEN (C6). A missing piece never stops the app: that
 * channel's copies fail and are logged, and the in-app invitation is unaffected (AC6.2.2).
 */
import { normalizeOrigin } from '@/lib/config';
import { HttpAgentInvitationClient, unconfiguredAgent } from './agent-client';
import { BrevoEmailSender, unconfiguredEmail } from './brevo';
import type { AgentInvitationClient, EmailSender } from './types';

type Env = Record<string, string | undefined>;

export const DEFAULT_SENDER_NAME = 'Connect';

const value = (env: Env, name: string) => env[name]?.trim() || null;

export function notificationsConfig(env: Env = process.env): {
  email: EmailSender;
  agent: AgentInvitationClient;
  appOrigin: string | null;
} {
  const apiKey = value(env, 'BREVO_API_KEY');
  const from = value(env, 'EMAIL_FROM');
  // Same normalising as the CSRF check, so a trailing slash or path cannot break C6 URLs.
  const appOrigin = normalizeOrigin(env.APP_ORIGIN);
  const internalToken = value(env, 'INTERNAL_TOKEN');
  return {
    email:
      apiKey && from
        ? new BrevoEmailSender({
            apiKey,
            sender: { email: from, name: value(env, 'EMAIL_FROM_NAME') ?? DEFAULT_SENDER_NAME },
          })
        : unconfiguredEmail,
    agent:
      appOrigin && internalToken
        ? new HttpAgentInvitationClient({ appOrigin, internalToken })
        : unconfiguredAgent,
    appOrigin,
  };
}
