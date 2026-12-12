/**
 * Structured JSON-line logger (NFR9.1). Emails are masked; passwords, cookies, tokens and
 * other secrets are never written (NFR5.1, NFR4.7).
 */
export type LogLevel = 'info' | 'warn' | 'error';

export interface LogFields {
  requestId?: string;
  participantId?: string;
  role?: string;
  detail?: unknown;
}

export interface Logger {
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

// Keys ending in these words are dropped (e.g. password, passwordHash, cookie, internalToken);
// `inputTokens`/`outputTokens` end in "tokens" and are kept.
const SECRET_KEY = /(pass(word)?|secret|cookies?|authorization|api[-_]?key|hash|token)$/i;
const EMAIL = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const MAX_DEPTH = 5;

export function maskEmail(value: string): string {
  return value.replace(EMAIL, (_m, first: string, domain: string) => `${first}***@${domain}`);
}

function sanitize(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return '[truncated]';
  if (typeof value === 'string') return maskEmail(value);
  if (value instanceof Error) {
    return { name: value.name, message: maskEmail(value.message) };
  }
  if (Array.isArray(value)) return value.map((v) => sanitize(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      if (SECRET_KEY.test(key)) continue;
      out[key] = sanitize(v, depth + 1);
    }
    return out;
  }
  return value;
}

export function createLogger(write: (line: string) => void): Logger {
  const emit = (level: LogLevel, event: string, fields: LogFields = {}) => {
    const entry = {
      ts: new Date().toISOString(),
      level,
      event,
      requestId: fields.requestId,
      participantId: fields.participantId,
      role: fields.role,
      detail: fields.detail === undefined ? undefined : sanitize(fields.detail),
    };
    write(JSON.stringify(entry));
  };
  return {
    info: (event, fields) => emit('info', event, fields),
    warn: (event, fields) => emit('warn', event, fields),
    error: (event, fields) => emit('error', event, fields),
  };
}

let sink: (line: string) => void = (line) => {
  console.log(line);
};

/** Replace where log lines go (tests). */
export function setLogSink(next: (line: string) => void): void {
  sink = next;
}

/** The app-wide logger; writes through the current sink. */
export const log: Logger = createLogger((line) => sink(line));
