/**
 * `npm run email:test -- <to-address>`: sends one sample invitation email through Brevo with the
 * same template and sender the app uses (U7, B7 "an invitation email on a phone"). Reads
 * BREVO_API_KEY, EMAIL_FROM, and EMAIL_FROM_NAME from the environment or .env.local.
 * Prints the Brevo message id and how long Brevo took; never prints the key.
 */
import { existsSync } from 'node:fs';
import { BrevoEmailSender } from '@/modules/notifications/brevo';
import { DEFAULT_SENDER_NAME } from '@/modules/notifications/config';
import { invitationEmail } from '@/modules/notifications/email-template';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

async function main(): Promise<void> {
  const to = process.argv[2]?.trim();
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new Error('Pass the address to send to: npm run email:test -- you@example.com');
  }
  if (!apiKey || !from) throw new Error('Set BREVO_API_KEY and EMAIL_FROM (see .env.example)');

  const sender = new BrevoEmailSender({
    apiKey,
    sender: { email: from, name: process.env.EMAIL_FROM_NAME?.trim() || DEFAULT_SENDER_NAME },
    timeoutMs: 15_000,
  });
  const inTwoDays = new Date(Date.now() + 2 * 24 * 3600 * 1000);
  inTwoDays.setUTCHours(18, 30, 0, 0);
  const message = invitationEmail({
    to: { email: to, name: to.split('@')[0]! },
    invitationId: 'email-test',
    content: {
      dateTime: inTwoDays.toISOString(),
      venueName: 'Biblioteca Café (test)',
      address: 'Calle de Atocha 10',
      hostName: 'Lucía',
    },
    appOrigin: null, // A sample invitation has no real response page.
  });
  const started = Date.now();
  const { messageId } = await sender.send(message);
  console.log(`sent to ${to} in ${Date.now() - started} ms, Brevo message id ${messageId ?? '?'}`);
}

main().catch((error: unknown) => {
  console.error(`email test failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
