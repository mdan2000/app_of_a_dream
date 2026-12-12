/**
 * Signed "I'm in" / "I can't go" links in demo emails. A person clicks one, or their agent
 * follows it after reading the email; no sign-in is needed, so the token itself is the proof.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface AnswerClaim {
  runId: string;
  invitationId: string;
  participantId: string;
  answer: 'yes' | 'no';
  /** The email round the answer belongs to. */
  round: number;
}

function mac(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function signAnswer(claim: AnswerClaim, secret: string): string {
  const payload = Buffer.from(JSON.stringify(claim)).toString('base64url');
  return `${payload}.${mac(payload, secret)}`;
}

/** The claim when the token is intact; null for anything tampered or malformed. */
export function verifyAnswer(token: string, secret: string): AnswerClaim | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = Buffer.from(mac(payload, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const claim = JSON.parse(Buffer.from(payload, 'base64url').toString()) as AnswerClaim;
    if (claim.answer !== 'yes' && claim.answer !== 'no') return null;
    return claim;
  } catch {
    return null;
  }
}
