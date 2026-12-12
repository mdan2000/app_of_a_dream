import { randomBytes } from 'node:crypto';
import { loadTestEnvFile } from './load-env';

loadTestEnvFile();

// Test-only values. Never the real Anthropic key: tests always run with LLM_MODE=fake.
process.env.LLM_MODE = 'fake';
process.env.SESSION_SECRET ??= randomBytes(32).toString('hex');
process.env.INTERNAL_TOKEN ??= randomBytes(16).toString('hex');
process.env.APP_ORIGIN ??= 'http://localhost:3100';
// Unit runs never connect; the integration setup replaces this with TEST_DATABASE_URL.
process.env.DATABASE_URL ??= 'postgresql://unused:unused@localhost:1/unused';
delete process.env.ANTHROPIC_API_KEY;
