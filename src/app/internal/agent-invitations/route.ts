/**
 * C6 POST /internal/agent-invitations (U6, FR8.3): the web app offers an approved meeting's
 * invitation to the participant's connected Muse/Dots agent. 202 queued in agent_outbox (the
 * agent picks it up with get_updates), 404 no connected agent, 401 bad token (constant-time
 * check). Not CSRF-checked: server-to-server only.
 */
import { runtimeConfig } from '@/lib/config';
import { json, parseBody, withRequest } from '@/lib/http';
import { verifyInternalToken } from '@/lib/internal-token';
import { log } from '@/lib/log';
import { agentInvitationSchema } from '@/lib/schemas';
import { agentGatewayEnabled } from '@/modules/agent-gateway/config';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const maxDuration = 10;

const noConnectedAgent = () => json({ error: 'no_connected_agent' }, { status: 404 });

export const POST = withRequest(
  async (ctx) => {
    if (
      !verifyInternalToken(
        ctx.request.headers.get('x-internal-token'),
        runtimeConfig().internalToken,
      )
    ) {
      return json({ error: 'unauthorized' }, { status: 401 });
    }
    const body = await parseBody(ctx.request, agentInvitationSchema);
    if (!agentGatewayEnabled()) return noConnectedAgent();
    const result = await services().agentGateway.queueInvitation(body);
    if (result === 'no_connected_agent') return noConnectedAgent();
    log.info('agent.invitation_queued', {
      requestId: ctx.requestId,
      participantId: body.participantId,
      detail: { invitationId: body.invitationId },
    });
    return json({ status: 'queued' }, { status: 202 });
  },
  { csrf: false },
);
