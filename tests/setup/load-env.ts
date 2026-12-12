import { existsSync } from 'node:fs';

/** Loads the git-ignored .env.test when present (never overrides variables already set). */
export function loadTestEnvFile(): void {
  if (existsSync('.env.test')) process.loadEnvFile('.env.test');
}
