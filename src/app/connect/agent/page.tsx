import { redirect } from 'next/navigation';
import { ConnectAgent } from '@/components/connect-agent';
import type { AgentType } from '@/contracts/identity';
import { requireRole, signInAgainIfMissing } from '@/lib/server-session';
import { agentGatewayEnabled } from '@/modules/agent-gateway/config';
import { services } from '@/stubs/register';

export const dynamic = 'force-dynamic';

/**
 * S4 Connect Muse / Dots (U6, US2.2). The agent comes from S2's card (?agent=muse|dots); a
 * resumed visit (BR1.2 routes muse/dots profiles here) keeps the profile's agent.
 * Switched off (FR3.6): back to S2, which then offers only our own agent.
 */
export default async function ConnectAgentPage({
  searchParams,
}: {
  searchParams: Promise<{ agent?: string | string[] }>;
}) {
  const session = await requireRole('participant');
  if (!agentGatewayEnabled()) redirect('/connect');
  const { agent } = await searchParams;
  let agentType: AgentType;
  if (agent === 'muse' || agent === 'dots') {
    agentType = agent;
  } else {
    const participant = await services()
      .identity.getParticipant(session.subjectId)
      .catch(signInAgainIfMissing);
    agentType = participant.profileSource === 'dots' ? 'dots' : 'muse';
  }
  return <ConnectAgent agentType={agentType} />;
}
