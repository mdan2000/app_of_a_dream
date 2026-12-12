/**
 * Environment configuration (BR1.7, NFR4.1). Secrets come only from the environment.
 * Each process checks only the variables it needs: the web runtime or the seed script.
 */
export type ConfigScope = 'runtime' | 'seed';
export type LlmMode = 'real' | 'fake';
type Env = Record<string, string | undefined>;

export interface RuntimeConfig {
  databaseUrl: string;
  sessionSecret: string;
  internalToken: string;
  anthropicApiKey: string | null;
  llmMode: LlmMode;
  llmTotalBudgetMs: number;
  isProduction: boolean;
  /** Expected Origin for CSRF checks; null means "same as the request URL's origin". */
  appOrigin: string | null;
}

export interface SeedConfig {
  databaseUrl: string;
  seedApproverEmail: string;
  seedApproverPassword: string;
  smokeApproverEmail: string | null;
  smokeApproverPassword: string | null;
}

export class ConfigError extends Error {
  constructor(
    readonly missing: string[],
    message?: string,
  ) {
    super(message ?? `Missing environment variables: ${missing.join(', ')}`);
    this.name = 'ConfigError';
  }
}

export const DEFAULT_LLM_TOTAL_BUDGET_MS = 41_000;
const MIN_SECRET_LENGTH = 32;

function requireVars(env: Env, names: string[]): void {
  const missing = names.filter((n) => !env[n] || env[n]!.trim() === '');
  if (missing.length > 0) throw new ConfigError(missing);
}

export function loadConfig(scope: 'runtime', env?: Env): RuntimeConfig;
export function loadConfig(scope: 'seed', env?: Env): SeedConfig;
export function loadConfig(scope: ConfigScope, env: Env = process.env): RuntimeConfig | SeedConfig {
  if (scope === 'seed') {
    requireVars(env, ['DATABASE_URL', 'SEED_APPROVER_EMAIL', 'SEED_APPROVER_PASSWORD']);
    return {
      databaseUrl: env.DATABASE_URL!,
      seedApproverEmail: env.SEED_APPROVER_EMAIL!,
      seedApproverPassword: env.SEED_APPROVER_PASSWORD!,
      smokeApproverEmail: env.SMOKE_APPROVER_EMAIL || null,
      smokeApproverPassword: env.SMOKE_APPROVER_PASSWORD || null,
    };
  }

  const llmMode: LlmMode = env.LLM_MODE === 'fake' ? 'fake' : 'real';
  const required = ['DATABASE_URL', 'SESSION_SECRET', 'INTERNAL_TOKEN'];
  if (llmMode === 'real') required.push('ANTHROPIC_API_KEY');
  requireVars(env, required);

  if (env.SESSION_SECRET!.length < MIN_SECRET_LENGTH) {
    throw new ConfigError(
      ['SESSION_SECRET'],
      `SESSION_SECRET must be at least ${MIN_SECRET_LENGTH} characters`,
    );
  }

  let llmTotalBudgetMs = DEFAULT_LLM_TOTAL_BUDGET_MS;
  if (env.LLM_TOTAL_BUDGET_MS) {
    llmTotalBudgetMs = Number(env.LLM_TOTAL_BUDGET_MS);
    if (!Number.isInteger(llmTotalBudgetMs) || llmTotalBudgetMs <= 0) {
      throw new ConfigError(
        ['LLM_TOTAL_BUDGET_MS'],
        'LLM_TOTAL_BUDGET_MS must be a positive integer',
      );
    }
  }

  return {
    databaseUrl: env.DATABASE_URL!,
    sessionSecret: env.SESSION_SECRET!,
    internalToken: env.INTERNAL_TOKEN!,
    anthropicApiKey: env.ANTHROPIC_API_KEY || null,
    llmMode,
    llmTotalBudgetMs,
    isProduction: env.NODE_ENV === 'production',
    appOrigin: env.APP_ORIGIN || null,
  };
}

let cached: RuntimeConfig | null = null;

/** Runtime config for the web app, read once and cached (fails fast, naming missing variables). */
export function runtimeConfig(): RuntimeConfig {
  cached ??= loadConfig('runtime');
  return cached;
}

/** Tests only: forget the cached config after changing process.env. */
export function resetConfigCache(): void {
  cached = null;
}
