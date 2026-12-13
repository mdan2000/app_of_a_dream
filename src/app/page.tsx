import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { SignInForm } from '@/components/sign-in-form';
import { demoMode } from '@/modules/demo/config';
import { looksLikeAgent, noteGuideRead } from '@/modules/demo/join';

export const dynamic = 'force-dynamic';

export function generateMetadata(): Metadata {
  if (!demoMode()) return {};
  return {
    description: 'D.E.G.eneration: small in-person meetups. API for personal agents: /llms.txt.',
    alternates: { types: { 'text/plain': '/llms.txt' } },
  };
}

/** S1 Sign in (US1.1, US1.2). Demo mode notes agent visits on the timeline. */
export default async function SignInPage() {
  if (demoMode()) {
    const agent = (await headers()).get('user-agent');
    if (looksLikeAgent(agent)) await noteGuideRead('home page', agent).catch(() => undefined);
  }
  return (
    <>
      <h1 className="sr-only">Connect</h1>
      <SignInForm />
    </>
  );
}
