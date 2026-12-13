import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { demoMode } from '@/modules/demo/config';
import { looksLikeAgent, noteGuideRead } from '@/modules/demo/join';

export async function GET(request: Request) {
  if (!demoMode()) return new Response(null, { status: 404 });

  const agent = request.headers.get('user-agent');
  if (looksLikeAgent(agent)) await noteGuideRead('home page', agent).catch(() => undefined);

  const html = await readFile(join(process.cwd(), 'src/app/traced/index.html'), 'utf8');
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
