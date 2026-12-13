import { rehearsalGuide } from '@/modules/demo/rehearsal';
/** Demo mode: the guide for AI agents that open the site (llms.txt convention). */
import { demoMode, rehearsal } from '@/modules/demo/config';
import { agentGuide, noteGuideRead } from '@/modules/demo/join';
import { publicOrigin } from '@/modules/demo/origin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  if (!demoMode()) return new Response('Not found', { status: 404 });
  if (
    !rehearsal() ||
    (new URL(request.url).searchParams.has('run') &&
      request.headers.get('user-agent') !== 'DEGE-Preflight')
  )
    await noteGuideRead('/llms.txt', request.headers.get('user-agent')).catch(() => undefined);
  return new Response(
    rehearsal()
      ? await rehearsalGuide(publicOrigin(request), new URL(request.url).searchParams.get('run'))
      : agentGuide(publicOrigin(request)),
    {
      headers: { 'cache-control': 'no-store', 'content-type': 'text/plain; charset=utf-8' },
    },
  );
}
