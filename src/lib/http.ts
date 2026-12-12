import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { Session } from '@/contracts/identity';
import { runtimeConfig } from './config';
import { Forbidden, NotFound, ServiceUnavailable, Unauthorized, ValidationError } from './errors';
import { log } from './log';
import { clearSessionCookie, sessionCookie, sessionFromRequest, signSession } from './session';

export const GENERIC_ERROR = 'Something went wrong. Try again.';

export interface RequestContext {
  request: Request;
  requestId: string;
  session: Session | null;
  /** Set-Cookie header for a fresh session of this subject and role. */
  startSession(subjectId: string, role: Session['role']): string;
  endSession(): string;
}

interface RouteOptions {
  /** Check Origin against the app's origin (state-changing browser routes). Default true for non-GET. */
  csrf?: boolean;
}

function expectedOrigin(request: Request): string {
  return runtimeConfig().appOrigin ?? new URL(request.url).origin;
}

/** CSRF (security-design): state-changing routes accept only a same-origin Origin header. */
const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Accepts a client-sent request id only when short and made of safe characters; otherwise generates one. */
export function safeRequestId(candidate: string | null | undefined): string {
  return candidate && SAFE_REQUEST_ID.test(candidate) ? candidate : randomUUID();
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  return origin !== null && origin === expectedOrigin(request);
}

export function json(body: unknown, init: ResponseInit = {}): Response {
  return Response.json(body, init);
}

export function errorResponse(error: unknown, requestId: string): Response {
  if (error instanceof ValidationError) {
    return json({ field: error.field, message: error.message }, { status: 400 });
  }
  if (error instanceof Unauthorized) return json({ error: 'unauthorized' }, { status: 401 });
  if (error instanceof Forbidden) return json({ error: 'forbidden' }, { status: 403 });
  if (error instanceof NotFound) return json({ error: 'not_found' }, { status: 404 });
  if (error instanceof ServiceUnavailable) {
    log.error('db.unavailable', { requestId, detail: { error } });
    return json({ error: 'service_unavailable', message: GENERIC_ERROR }, { status: 503 });
  }
  log.error('request.failed', { requestId, detail: { error } });
  return json({ error: 'internal', message: GENERIC_ERROR }, { status: 500 });
}

/**
 * Wraps a route handler: request id, session from the signed cookie, CSRF check, logging and
 * error mapping (ServiceUnavailable -> 503 JSON; validation -> 400 {field, message}).
 */
export function withRequest<C = unknown>(
  handler: (ctx: RequestContext, routeContext: C) => Promise<Response>,
  options: RouteOptions = {},
): (request: Request, routeContext?: C) => Promise<Response> {
  return async (request, routeContext) => {
    const requestId = safeRequestId(request.headers.get('x-request-id'));
    try {
      const config = runtimeConfig();
      const csrf = options.csrf ?? request.method !== 'GET';
      if (csrf && !isSameOrigin(request)) {
        log.warn('csrf.rejected', { requestId, detail: { path: new URL(request.url).pathname } });
        return json({ error: 'forbidden' }, { status: 403 });
      }
      const cookieOptions = { secure: config.isProduction };
      const ctx: RequestContext = {
        request,
        requestId,
        session: sessionFromRequest(request, config.sessionSecret),
        startSession: (subjectId, role) =>
          sessionCookie(
            signSession({ subjectId, role, issuedAt: Date.now() }, config.sessionSecret),
            cookieOptions,
          ),
        endSession: () => clearSessionCookie(cookieOptions),
      };
      const response = await handler(ctx, routeContext as C);
      response.headers.set('x-request-id', requestId);
      return response;
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}

/** Parses a JSON body with a zod schema; failures become ValidationError naming the field. */
export async function parseBody<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ValidationError('body', 'Send a JSON body');
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path.map(String).join('.') || 'body';
    throw new ValidationError(field, issue?.message ?? 'Invalid request body');
  }
  return result.data;
}

/** Participant routes: the session's participant id, never one from the body. */
export function requireParticipantId(ctx: RequestContext): string {
  if (!ctx.session || ctx.session.role !== 'participant') throw new Unauthorized();
  return ctx.session.subjectId;
}
