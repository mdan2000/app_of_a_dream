/**
 * Vitest globalSetup for the integration project: resets the test database once per run.
 * Needs TEST_DATABASE_URL (Postgres 16 from docker-compose.test.yml, port 5433).
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadTestEnvFile } from './load-env';

export function requireTestDatabaseUrl(): string {
  loadTestEnvFile();
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Start Postgres with `docker compose -f docker-compose.test.yml up -d` ' +
        'and set TEST_DATABASE_URL in .env.test (see .env.example).',
    );
  }
  return url;
}

export default function setup(): void {
  const url = requireTestDatabaseUrl();
  // Run the Prisma CLI through node itself: `npx` is `npx.cmd` on Windows and cannot be spawned
  // without a shell.
  const prismaCli = fileURLToPath(
    new URL('../../node_modules/prisma/build/index.js', import.meta.url),
  );
  execFileSync(process.execPath, [prismaCli, 'migrate', 'reset', '--force', '--skip-seed'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  });
}
