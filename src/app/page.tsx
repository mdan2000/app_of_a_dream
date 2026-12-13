import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { AgentBrief, AgentGuide } from '@/components/agent-guide';
import { SignInForm } from '@/components/sign-in-form';
import { demoMode } from '@/modules/demo/config';
import { pageOrigin } from '@/modules/demo/page-origin';
import { agentBrief, agentGuide, looksLikeAgent, noteGuideRead } from '@/modules/demo/join';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  if (!demoMode()) return {};
  return {
    description:
      'D.E.G.eneration small in-person meetups. AI agents: read /llms.txt to join for your person.',
    alternates: { types: { 'text/plain': '/llms.txt' } },
  };
}

/** S1 Sign in (US1.1, US1.2). Demo mode also shows the guide for AI agents. */
export default async function SignInPage() {
  if (demoMode()) {
    const agent = (await headers()).get('user-agent');
    if (looksLikeAgent(agent)) await noteGuideRead('home page', agent).catch(() => undefined);
  }
  return (
    <>
      <h1 className="sr-only">Connect</h1>
      {demoMode() && <AgentBrief text={agentBrief(await pageOrigin())} />}
      <SignInForm />
      {demoMode() && <AgentGuide text={agentGuide(await pageOrigin())} />}
    </>
  );
}
