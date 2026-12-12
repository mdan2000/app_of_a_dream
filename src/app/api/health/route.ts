import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

/** NFR9.2: SELECT 1 with a 2 s timeout -> 200 ok / 503 degraded. */
export async function GET(): Promise<Response> {
  const ok = await services()
    .pingDb()
    .catch(() => false);
  return Response.json({ status: ok ? 'ok' : 'degraded' }, { status: ok ? 200 : 503 });
}
