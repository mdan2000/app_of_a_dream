/**
 * C8 /api/agent-link (U6, FR3.4, FR3.5). POST: a one-time link code for the signed-in participant
 * and the MCP address (S4). GET: waiting | connected (plus any estimatedFields), polled by S4. The participant id comes from
 * the session only; POST keeps withRequest's same-origin check.
 */
import { runtimeConfig } from '@/lib/config';
import { NotFound } from '@/lib/errors';
import { json, parseBody, requireParticipantId, withRequest } from '@/lib/http';
import { agentLinkSchema } from '@/lib/schemas';
import { agentGatewayEnabled } from '@/modules/agent-gateway/config';
import { formatLinkCode } from '@/modules/agent-gateway/link-codes';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

export const POST = withRequest(async (ctx) => {
  const participantId = requireParticipantId(ctx);
  if (!agentGatewayEnabled()) throw new NotFound('The Muse/Dots option is switched off');
  const { agentType, renew } = await parseBody(ctx.request, agentLinkSchema);
  const link = await services().agentGateway.createLink(participantId, agentType, { renew });
  const origin = runtimeConfig().appOrigin ?? new URL(ctx.request.url).origin;
  return json({ linkCode: formatLinkCode(link.linkCode), mcpUrl: `${origin}/api/mcp` });
});

export const GET = withRequest(async (ctx) => {
  const participantId = requireParticipantId(ctx);
  const gateway = services().agentGateway;
  const status = await gateway.linkStatus(participantId);
  // Additive: the fields the platform estimated, so S4 can say so (only when there are some).
  const estimatedFields =
    status === 'connected' ? await gateway.estimatedFields(participantId) : [];
  return json(estimatedFields.length > 0 ? { status, estimatedFields } : { status });
});
