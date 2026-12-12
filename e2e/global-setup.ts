/**
 * Playwright global setup for the local / CI skeleton journey: resets the test database and
 * seeds it (W5). The approver credentials come from SEED_APPROVER_* or are generated per run.
 */
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

export default function globalSetup(): void {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL is not set (see .env.example and docker-compose.test.yml).');
  }
  process.env.SEED_APPROVER_EMAIL ??= `approver-${randomBytes(4).toString('hex')}@e2e.test`;
  process.env.SEED_APPROVER_PASSWORD ??= randomBytes(24).toString('base64url');

  const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url };
  // `npx` is `npx.cmd` on Windows, which needs a shell; the arguments are fixed strings.
  const options = { stdio: 'inherit' as const, env, shell: process.platform === 'win32' };
  execFileSync('npx', ['prisma', 'migrate', 'reset', '--force', '--skip-seed'], options);
  execFileSync('npx', ['tsx', 'prisma/seed.ts'], options);
}
