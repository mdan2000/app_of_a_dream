import type { LlmRequest, LlmResponse } from '@/contracts/llm';
import { FakeLlm } from '@/lib/llm/fake';
import { ruleGroup } from '@/modules/matching/rule-grouper';
import type { GroupingRequestData } from '@/modules/matching/claude-grouper';
import type { Candidate } from '@/modules/matching/types';

/** The candidate data the grouper sent in `messages` (never in `system`). */
export function sentData(request: LlmRequest): GroupingRequestData {
  return JSON.parse(request.messages[0]!.content) as GroupingRequestData;
}

/** A well-behaved fake Claude: groups the sent candidates by slot, after an optional delay. */
export function slotGroupingClaude(delayMs = 0): FakeLlm {
  return new FakeLlm(async (request): Promise<LlmResponse> => {
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    const data = sentData(request);
    const people: Candidate[] = data.candidates.map((c) => ({
      participantId: c.id,
      name: c.id,
      city: data.city,
      interestsGoals: c.interestsGoals,
      helpWith: c.helpWith,
      comfortLevel: c.comfortLevel,
      preferredGroupSize: c.preferredGroupSize,
      freeSlots: c.freeSlots,
      budgetMax: c.budgetMax,
    }));
    const { groups } = ruleGroup(people, {
      minGroup: data.minGroup,
      maxGroup: data.maxGroup,
      cheapestVenuePrice: data.cheapestVenuePrice,
    });
    const json = {
      groups: groups.map((g) => ({
        memberIds: g.memberIds,
        reason: 'You share interests and goals in AI products.',
      })),
    };
    return { text: JSON.stringify(json), json };
  });
}
