/**
 * Demo mode: nothing ever waits for the person. Whatever way their agent came in (MCP, the join
 * link, or browsing our chat like a person), once it has shared anything DEGE estimates the rest
 * of the profile and carries on.
 */
import type { Participant, ProfilePatch } from '@/contracts/identity';
import { defaultsFor, missingFields } from '@/modules/agent-gateway/follow-ups';
import { services } from '@/stubs/register';

/** Budget DEGE assumes when nobody said: enough for most demo places. */
export const DEMO_DEFAULT_BUDGET = 20;

/** The patch that completes the profile; null when it is already complete. */
export function demoCompletion(p: Participant): ProfilePatch | null {
  const missing = missingFields(p);
  if (missing.length === 0) return null;
  const patch: ProfilePatch = { ...defaultsFor(missing) };
  if (missing.includes('budgetMax')) patch.budgetMax = DEMO_DEFAULT_BUDGET;
  if (missing.includes('city') || p.city === 'Other') patch.city = 'Madrid';
  return patch;
}

/** Completes the person's profile with estimates; returns the fields it estimated. */
export async function completeWithEstimates(participantId: string): Promise<string[]> {
  const identity = services().identity;
  const person = await identity.getParticipant(participantId);
  const patch = demoCompletion(person);
  if (!patch) return [];
  await identity.updateProfile({ participantId, patch, source: 'chat' });
  return Object.keys(patch);
}
