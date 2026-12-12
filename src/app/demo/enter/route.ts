/**
 * Team link to the control room: /demo/enter?key=<DEMO_CONTROL_KEY>. A right key stores it in an
 * HttpOnly cookie for 7 days and opens /demo; anything else is "Not found", like the real site.
 */
import { DEMO_COOKIE, demoKeyMatches, demoMode } from '@/modules/demo/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: Request): Response {
  const url = new URL(request.url);
  const key = url.searchParams.get('key');
  if (!demoMode() || !demoKeyMatches(key)) return new Response('Not found', { status: 404 });
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return new Response(null, {
    status: 303,
    headers: {
      location: '/demo',
      'set-cookie': `${DEMO_COOKIE}=${encodeURIComponent(key!)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}${secure}`,
    },
  });
}
