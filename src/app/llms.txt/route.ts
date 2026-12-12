/** Demo mode: the guide for AI agents that open the site (llms.txt convention). */
import { demoMode } from '@/modules/demo/config';
import { agentGuide } from '@/modules/demo/join';
import { publicOrigin } from '@/modules/demo/origin';

export const dynamic = 'force-dynamic';

export function GET(request: Request): Response {
  if (!demoMode()) return new Response('Not found', { status: 404 });
  return new Response(agentGuide(publicOrigin(request)), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}
