/** Demo mode: the guide for AI agents that open the site (llms.txt convention). */
import { demoMode } from '@/modules/demo/config';
import { agentGuide, noteGuideRead } from '@/modules/demo/join';
import { publicOrigin } from '@/modules/demo/origin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  if (!demoMode()) return new Response('Not found', { status: 404 });
  await noteGuideRead('/llms.txt', request.headers.get('user-agent')).catch(() => undefined);
  return new Response(agentGuide(publicOrigin(request)), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}
