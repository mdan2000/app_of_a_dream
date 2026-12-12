/** FR6.7: Claude's grouping output is checked for shape and hard filters before it is used. */
import { z } from 'zod';
import { checkGroup } from './filters';
import type { Candidate, GroupingContext, ProposedGroup } from './types';

const replySchema = z.object({
  groups: z.array(
    z.object({
      memberIds: z.array(z.string()),
      reason: z.string(),
    }),
  ),
});

export type ValidationResult = { ok: true; groups: ProposedGroup[] } | { ok: false; error: string };

const REASON_MAX = 300;

export function validateGrouping(
  raw: unknown,
  candidates: readonly Candidate[],
  ctx: GroupingContext,
): ValidationResult {
  const parsed = replySchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'shape: not {groups: [{memberIds, reason}]}' };

  const byId = new Map(candidates.map((c) => [c.participantId, c]));
  const seen = new Set<string>();
  const groups: ProposedGroup[] = [];

  for (const [index, group] of parsed.data.groups.entries()) {
    const reason = group.reason.trim();
    if (reason === '' || reason.length > REASON_MAX) {
      return { ok: false, error: `group ${index}: reason must be one short sentence` };
    }
    const members: Candidate[] = [];
    for (const id of group.memberIds) {
      const member = byId.get(id);
      if (!member) return { ok: false, error: `group ${index}: unknown id ${id}` };
      if (seen.has(id)) return { ok: false, error: `group ${index}: ${id} is listed twice` };
      seen.add(id);
      members.push(member);
    }
    const breach = checkGroup(members, ctx);
    if (breach) return { ok: false, error: `group ${index}: breaks ${breach}` };
    groups.push({ memberIds: [...group.memberIds], reason });
  }
  return { ok: true, groups };
}
