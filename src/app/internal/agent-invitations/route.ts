/**
 * C6 internal route stub. U6 fills it (queue in agent_outbox -> 202). Until then a valid token
 * gets 404 "participant has no connected agent". Not CSRF-checked: server-to-server only.
 */
import { runtimeConfig } from '@/lib/config';
import { json, parseBody, withRequest } from '@/lib/http';
import { verifyInternalToken } from '@/lib/internal-token';
import { agentInvitationSchema } from '@/lib/schemas';

export const runtime = 'nodejs';
export const maxDuration = 10;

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
    await parseBody(ctx.request, agentInvitationSchema);
    return json({ error: 'no_connected_agent' }, { status: 404 });
  },
  { csrf: false },
);
