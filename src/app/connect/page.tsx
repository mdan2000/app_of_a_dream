import { PageTitle, Text } from '@/components/page-title';
import { requireRole } from '@/lib/server-session';
import { AgentOptions } from '@/slots/connect/agent-options';
import { OurAgentOption } from '@/slots/connect/our-agent-option';

export const dynamic = 'force-dynamic';

/** S2 Connect your agent. Slots (C10): agentOptions (U6), ourAgentOption (U2). */
export default async function ConnectPage() {
  await requireRole('participant');
  return (
    <>
      <PageTitle k="connect.title" />
      <Text k="connect.note" className="mt-2 text-lg text-muted-foreground" />
      <div className="mt-6 space-y-3">
        <AgentOptions />
        <OurAgentOption />
      </div>
    </>
  );
}
