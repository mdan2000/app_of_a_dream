import type { Participant } from '@/contracts/identity';
import type { Status } from '@/contracts/status';
import { hasAnyProfilePart } from './rules';

export const ROUTES = {
  connect: '/connect', // S2
  chat: '/chat', // S3
  connectAgent: '/connect/agent', // S4 (U6)
  me: '/me', // S5
  approver: '/approver', // S7
  invitation: (id: string) => `/invitation/${encodeURIComponent(id)}`, // S6
} as const;

/**
 * BR1.2: the first matching condition, in order: invited -> S6; complete -> S5;
 * muse/dots source -> S4; any profile part -> S3; otherwise S2.
 */
export function nextRoute(participant: Participant, status: Status): string {
  if (status.state === 'invited' && status.invitationId)
    return ROUTES.invitation(status.invitationId);
  if (participant.profileStatus === 'complete') return ROUTES.me;
  if (participant.profileSource === 'muse' || participant.profileSource === 'dots') {
    return ROUTES.connectAgent;
  }
  if (hasAnyProfilePart(participant)) return ROUTES.chat;
  return ROUTES.connect;
}
