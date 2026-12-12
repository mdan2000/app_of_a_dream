/**
 * FR3.5 one-time link codes. A code ties an agent to exactly one participant: 8 characters with
 * no look-alikes (no 0/O, 1/I). Unused, it expires 30 minutes after it is issued; from its first
 * use it stays valid for 24 hours. A new code for the same person expires the old one.
 * Wrong, expired and unknown codes all get one message and change nothing (AC2.2.4).
 */
import { randomBytes } from 'node:crypto';
import type { AgentType } from '@/contracts/identity';
import type { AgentGatewayStore } from './store';
import type { AgentLink } from './types';

/** 32 characters, so each random byte maps evenly (byte & 31). */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 8;
export const UNUSED_CODE_MS = 30 * 60_000;
export const USED_CODE_MS = 24 * 60 * 60_000;
export const INVALID_CODE_MESSAGE = 'This code is invalid or expired.';
const MAX_ATTEMPTS = 5;

export class InvalidLinkCode extends Error {
  constructor() {
    super(INVALID_CODE_MESSAGE);
    this.name = 'InvalidLinkCode';
  }
}

export function generateLinkCode(random: (size: number) => Buffer = randomBytes): string {
  const bytes = random(CODE_LENGTH);
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) code += CODE_ALPHABET[bytes[i]! & 31];
  return code;
}

/** Upper-cased, with spaces and dashes removed (agents may send "abcd-efgh"). */
export function normalizeLinkCode(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

export function formatLinkCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** The link when it can still be used at `now`; otherwise InvalidLinkCode. */
export function requireUsableLink(link: AgentLink | null, now: Date): AgentLink {
  if (!link || link.status === 'expired' || now.getTime() >= link.expiresAt.getTime()) {
    throw new InvalidLinkCode();
  }
  return link;
}

/** Looks a code up and checks it; unknown, malformed and expired codes are all invalid. */
export async function findUsableLink(
  store: AgentGatewayStore,
  rawCode: string,
  now: Date,
): Promise<AgentLink> {
  const code = normalizeLinkCode(rawCode);
  if (code.length !== CODE_LENGTH) throw new InvalidLinkCode();
  return requireUsableLink(await store.findLink(code), now);
}

export async function issueLink(
  store: AgentGatewayStore,
  input: { participantId: string; agentType: AgentType; now: Date; gen?: () => string },
): Promise<AgentLink> {
  const gen = input.gen ?? (() => generateLinkCode());
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const saved = await store.replaceLink({
      linkCode: gen(),
      participantId: input.participantId,
      agentType: input.agentType,
      createdAt: input.now,
      expiresAt: new Date(input.now.getTime() + UNUSED_CODE_MS),
    });
    if (saved) return saved;
  }
  throw new Error('Could not generate a free link code');
}
