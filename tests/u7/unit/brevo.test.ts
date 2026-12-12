import { describe, expect, it, vi } from 'vitest';
import { BREVO_URL, BrevoEmailSender, unconfiguredEmail } from '@/modules/notifications/brevo';

const message = {
  to: { email: 'rafael@example.com', name: 'Rafael' },
  subject: 'Hi',
  html: '<p>Hi</p>',
  text: 'Hi',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function sender(fetchImpl: typeof fetch) {
  return new BrevoEmailSender({
    apiKey: 'xkeysib-test',
    sender: { email: 'team@example.com', name: 'Connect' },
    fetch: fetchImpl,
  });
}

describe('Brevo email sender', () => {
  it('posts the transactional email with the api-key header and returns the message id', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(reply(201, { messageId: '<m1@brevo>' }));
    expect(await sender(send).send(message)).toEqual({ messageId: '<m1@brevo>' });
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe(BREVO_URL);
    expect(init!.method).toBe('POST');
    expect((init!.headers as Record<string, string>)['api-key']).toBe('xkeysib-test');
    expect(JSON.parse(init!.body as string)).toEqual({
      sender: { email: 'team@example.com', name: 'Connect' },
      to: [{ email: 'rafael@example.com', name: 'Rafael' }],
      subject: 'Hi',
      htmlContent: '<p>Hi</p>',
      textContent: 'Hi',
    });
    expect(init!.signal).toBeInstanceOf(AbortSignal);
  });

  it('throws with Brevo’s error code, never the key, when the email is refused', async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValue(reply(400, { code: 'invalid_parameter', message: 'sender not valid' }));
    const error = await sender(send)
      .send(message)
      .catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe('brevo 400 invalid_parameter sender not valid');
    expect((error as Error).message).not.toContain('xkeysib');
  });

  it('throws when Brevo cannot be reached or answers with a non-JSON error', async () => {
    await expect(
      sender(vi.fn<typeof fetch>().mockRejectedValue(new TypeError('fetch failed'))).send(message),
    ).rejects.toThrow('fetch failed');
    await expect(
      sender(vi.fn<typeof fetch>().mockResolvedValue(new Response('down', { status: 503 }))).send(
        message,
      ),
    ).rejects.toThrow('brevo 503');
  });

  it("gives up when the caller's time runs out, before its own 2.5 s", async () => {
    const hang = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise<Response>((_, reject) =>
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason)),
        ),
    );
    const started = Date.now();
    await expect(sender(hang).send(message, { timeoutMs: 80 })).rejects.toBeDefined();
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it('the unconfigured sender always fails with email_not_configured', async () => {
    await expect(unconfiguredEmail.send(message)).rejects.toThrow('email_not_configured');
  });
});
