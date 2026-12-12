/**
 * Demo mode: an agent that cannot use MCP joins with one POST {email, name?, description}.
 * Not CSRF-checked: callers are agents, not browsers.
 */
import { z } from 'zod';
import { log } from '@/lib/log';
import { demoMode } from '@/modules/demo/config';
import { EMAIL_PATTERN, joinByEmail } from '@/modules/demo/join';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const body = z.object({
  email: z.string().trim().max(320).regex(EMAIL_PATTERN),
  name: z.string().trim().max(80).optional(),
  description: z.string().trim().min(1).max(4000),
});

export async function POST(request: Request): Promise<Response> {
  if (!demoMode()) return Response.json({ error: 'not_found' }, { status: 404 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      {
        error: 'invalid',
        message: 'Send JSON {"email": "...", "name": "...", "description": "..."}.',
      },
      { status: 400 },
    );
  }
  try {
    return Response.json(await joinByEmail(parsed.data, 'joined over HTTP'));
  } catch (error) {
    log.error('demo.join_failed', { detail: { error } });
    return Response.json(
      { error: 'failed', message: 'Nothing was saved. Try again.' },
      { status: 500 },
    );
  }
}
