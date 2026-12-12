import { json, parseBody, withRequest } from '@/lib/http';
import { log } from '@/lib/log';
import { approverSignInSchema } from '@/lib/schemas';
import { ROUTES } from '@/modules/identity/routing';
import { services } from '@/stubs/register';

export const runtime = 'nodejs';
export const maxDuration = 10;

/** W2 / US1.2 / BR1.5: same refusal for unknown email and wrong password, no data. */
export const POST = withRequest(async (ctx) => {
  const input = await parseBody(ctx.request, approverSignInSchema);
  const result = await services().identity.verifyApprover(input);
  if (result === 'denied') {
    log.warn('approver.denied', { requestId: ctx.requestId, detail: { email: input.email } });
    return json({ message: 'Not an approver account' }, { status: 401 });
  }
  log.info('approver.signed_in', { requestId: ctx.requestId, role: 'approver' });
  return json(
    { next: ROUTES.approver },
    { headers: { 'set-cookie': ctx.startSession(result.email, 'approver') } },
  );
});
