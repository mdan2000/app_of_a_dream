/**
 * Email through Brevo's transactional API (free tier, chosen under the project cost rule):
 * POST https://api.brevo.com/v3/smtp/email with the `api-key` header; 201 returns `messageId`.
 * The sender must be an address verified in the Brevo account (no own domain needed).
 */
import type { EmailMessage, EmailSender } from './types';

export const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
/** Under U4's 3 s per-channel wait, so a slow provider fails here rather than being abandoned. */
export const BREVO_TIMEOUT_MS = 2_500;

export class BrevoEmailSender implements EmailSender {
  constructor(
    private readonly options: {
      apiKey: string;
      sender: { email: string; name: string };
      fetch?: typeof fetch;
      timeoutMs?: number;
    },
  ) {}

  async send(
    message: EmailMessage,
    options: { timeoutMs?: number } = {},
  ): Promise<{ messageId?: string }> {
    const own = this.options.timeoutMs ?? BREVO_TIMEOUT_MS;
    const timeoutMs = Math.min(own, options.timeoutMs ?? own);
    const doFetch = this.options.fetch ?? fetch;
    const response = await doFetch(BREVO_URL, {
      method: 'POST',
      headers: {
        'api-key': this.options.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: this.options.sender,
        to: [message.to],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = (await response.json().catch(() => null)) as {
      messageId?: string;
      code?: string;
      message?: string;
    } | null;
    if (!response.ok) {
      // Brevo errors are { code, message }; neither contains the API key.
      throw new Error(`brevo ${response.status} ${body?.code ?? ''} ${body?.message ?? ''}`.trim());
    }
    return body?.messageId ? { messageId: body.messageId } : {};
  }
}

/** Used when BREVO_API_KEY or EMAIL_FROM is missing (local dev, CI): every send fails, honestly. */
export const unconfiguredEmail: EmailSender = {
  async send() {
    throw new Error('email_not_configured');
  },
};
