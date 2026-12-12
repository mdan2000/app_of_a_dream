import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

if (!process.env.E2E_BASE_URL && existsSync('.env.test')) process.loadEnvFile('.env.test');

/**
 * Local / CI: starts the built app on port 3100 against the test database with LLM_MODE=fake,
 * seeded by e2e/global-setup.ts.
 * Post-deploy: set E2E_BASE_URL (the PROD_URL) and only e2e/post-deploy.spec.ts runs against it.
 */
const remoteBaseUrl = process.env.E2E_BASE_URL;
const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? '';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: remoteBaseUrl ?? 'http://localhost:3100',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  ...(remoteBaseUrl
    ? {}
    : {
        globalSetup: './e2e/global-setup.ts',
        webServer: {
          command: 'npx next start -p 3100',
          url: 'http://localhost:3100/api/health',
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          env: {
            DATABASE_URL: testDatabaseUrl,
            DIRECT_URL: testDatabaseUrl,
            LLM_MODE: 'fake',
            APP_ORIGIN: 'http://localhost:3100',
            SESSION_SECRET: process.env.SESSION_SECRET ?? '',
            INTERNAL_TOKEN: process.env.INTERNAL_TOKEN ?? '',
          },
        },
      }),
});
