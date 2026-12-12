import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const alias = { '@': fileURLToPath(new URL('./src', import.meta.url)) };

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/**/unit/**/*.test.ts'],
          setupFiles: ['tests/setup/env.ts'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['tests/**/*.dom.test.tsx'],
          setupFiles: ['tests/setup/env.ts'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'integration',
          environment: 'node',
          include: ['tests/**/integration/**/*.test.ts'],
          globalSetup: ['tests/setup/db.ts'],
          setupFiles: ['tests/setup/env.ts', 'tests/setup/db-each.ts'],
          // One shared Postgres database: files must not truncate each other's rows.
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      // Team rule: the 80% line floor covers core logic only; screens and scripts are excluded.
      include: ['src/lib/**', 'src/modules/**', 'src/stubs/**'],
      reporter: ['text-summary', 'text'],
      thresholds: { lines: 80 },
    },
  },
});
