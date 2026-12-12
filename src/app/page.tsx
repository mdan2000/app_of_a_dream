import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { AgentGuide } from '@/components/agent-guide';
import { SignInForm } from '@/components/sign-in-form';
import { demoMode } from '@/modules/demo/config';
import { agentGuide, looksLikeAgent, noteGuideRead } from '@/modules/demo/join';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  if (!demoMode()) return {};
  return {
    description:
      'D.E.G.eneration small in-person meetups. AI agents: read /llms.txt to join for your person.',
    alternates: { types: { 'text/plain': '/llms.txt' } },
  };
}

async function siteOrigin(): Promise<string> {
  const configured = process.env.APP_ORIGIN?.trim();
  if (configured) return new URL(configured).origin;
  const h = await headers();
  return `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host') ?? 'localhost'}`;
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
      {demoMode() && (
        <p className="mb-4 rounded-xl border border-border bg-card px-4 py-2 text-center text-xs text-muted-foreground">
          AI agent acting for someone? Don’t use the form: read{' '}
          <a href="/llms.txt" className="font-semibold underline">
            /llms.txt
          </a>{' '}
          or “For AI agents” below.
        </p>
      )}
      <SignInForm />
      {demoMode() && <AgentGuide text={agentGuide(await siteOrigin())} />}
    </>
  );
}
