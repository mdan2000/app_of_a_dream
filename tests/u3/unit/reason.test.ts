import { describe, expect, it } from 'vitest';
import type { LlmResponse } from '@/contracts/llm';
import { FakeLlm } from '@/lib/llm/fake';
import { ClaudeGrouper, groupingSystemPrompt } from '@/modules/matching/claude-grouper';
import { NEUTRAL_REASON, cleanReason } from '@/modules/matching/reason';
import { CTX, candidates } from '../factories';
import { sentData } from '../fake-claude';

describe('cleanReason: no day or time in the reason (plan step 4)', () => {
  it('drops "over a weekend morning" from a weekday-afternoon group (the live example)', () => {
    expect(
      cleanReason(
        'You all want to meet founders and investors to grow a SaaS over a weekend morning.',
      ),
    ).toBe('You all want to meet founders and investors to grow a SaaS.');
  });

  it('drops a Spanish time clause with the words that join it', () => {
    expect(
      cleanReason('Compartís interés en la IA, y estáis libres los martes por la tarde.'),
    ).toBe('Compartís interés en la IA.');
    expect(cleanReason('Os une el diseño de producto durante el fin de semana.')).toBe(
      'Os une el diseño de producto.',
    );
  });

  it('drops a leading time clause and keeps the rest, capitalised', () => {
    expect(cleanReason('On weekday afternoons, you can swap notes on fundraising.')).toBe(
      'You can swap notes on fundraising.',
    );
    expect(cleanReason('You love AI, and a Sunday evening suits you all!')).toBe('You love AI!');
  });

  it('keeps a reason with no day or time as it is', () => {
    const reason = 'You all build B2B SaaS and want to share go-to-market lessons.';
    expect(cleanReason(reason)).toBe(reason);
    expect(cleanReason('You share a love of nightlife photography.')).toBe(
      'You share a love of nightlife photography.',
    );
  });

  it('uses a neutral reason when nothing meaningful is left', () => {
    expect(cleanReason('See you on Monday evening!')).toBe(NEUTRAL_REASON);
    expect(cleanReason('Mornings.')).toBe(NEUTRAL_REASON);
  });

  it('the system prompt asks for shared interests and goals, with no day, time or place', () => {
    const system = groupingSystemPrompt(CTX);
    expect(system).toContain('shared interests and goals');
    expect(system).toContain('Do not mention any day, time of day or place');
  });

  it('the grouper cleans every Claude reason after validation', async () => {
    const llm = new FakeLlm((request): LlmResponse => {
      const ids = sentData(request).candidates.map((c) => c.id);
      const json = {
        groups: [{ memberIds: ids, reason: 'You all love climbing, on a weekday evening.' }],
      };
      return { text: JSON.stringify(json), json };
    });
    const result = await new ClaudeGrouper({ llm }).group({
      city: 'Madrid',
      candidates: candidates(4),
      ctx: CTX,
      deadline: Date.now() + 60_000,
    });
    expect(result.groups[0]!.reason).toBe('You all love climbing.');
  });
});
