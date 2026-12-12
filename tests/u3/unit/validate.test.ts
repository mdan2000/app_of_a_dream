import { describe, expect, it } from 'vitest';
import { validateGrouping } from '@/modules/matching/validate';
import { CTX, candidate, candidates } from '../factories';

describe("Claude's grouping output check (FR6.7, AC4.2.2, AC4.2.4)", () => {
  const people = candidates(7);
  const ids = people.map((p) => p.participantId);
  const reason = 'All of you like board games and are free on weekday evenings.';

  it('accepts well-formed groups that pass the hard filters', () => {
    const result = validateGrouping(
      {
        groups: [
          { memberIds: ids.slice(0, 3), reason },
          { memberIds: ids.slice(3, 7), reason },
        ],
      },
      people,
      CTX,
    );
    expect(result).toEqual({
      ok: true,
      groups: [
        { memberIds: ids.slice(0, 3), reason },
        { memberIds: ids.slice(3, 7), reason },
      ],
    });
  });

  it('accepts leaving some candidates out (they are retried later)', () => {
    const result = validateGrouping(
      { groups: [{ memberIds: ids.slice(0, 3), reason }] },
      people,
      CTX,
    );
    expect(result.ok).toBe(true);
  });

  it('rejects malformed output', () => {
    for (const raw of [
      null,
      'groups',
      {},
      { groups: 'x' },
      { groups: [{ memberIds: ids.slice(0, 3) }] },
      { groups: [{ memberIds: [1, 2, 3], reason }] },
    ]) {
      const result = validateGrouping(raw, people, CTX);
      expect(result.ok).toBe(false);
    }
  });

  it('rejects an empty or missing reason', () => {
    const result = validateGrouping(
      { groups: [{ memberIds: ids.slice(0, 3), reason: '   ' }] },
      people,
      CTX,
    );
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('reason') });
  });

  it('rejects unknown ids and anyone listed twice', () => {
    expect(
      validateGrouping(
        { groups: [{ memberIds: [...ids.slice(0, 2), 'ghost'], reason }] },
        people,
        CTX,
      ),
    ).toMatchObject({ ok: false, error: expect.stringContaining('unknown') });
    expect(
      validateGrouping(
        {
          groups: [
            { memberIds: ids.slice(0, 3), reason },
            { memberIds: [ids[2]!, ids[3]!, ids[4]!], reason },
          ],
        },
        people,
        CTX,
      ),
    ).toMatchObject({ ok: false, error: expect.stringContaining('twice') });
  });

  it('rejects a group outside 3-15 people', () => {
    expect(
      validateGrouping({ groups: [{ memberIds: ids.slice(0, 2), reason }] }, people, CTX),
    ).toMatchObject({ ok: false, error: expect.stringContaining('size') });
    const many = candidates(16);
    expect(
      validateGrouping(
        { groups: [{ memberIds: many.map((p) => p.participantId), reason }] },
        many,
        CTX,
      ),
    ).toMatchObject({ ok: false, error: expect.stringContaining('size') });
  });

  it('rejects a group that breaks a hard filter', () => {
    const odd = candidate({ freeSlots: ['weekend-morning'] });
    expect(
      validateGrouping(
        { groups: [{ memberIds: [ids[0]!, ids[1]!, odd.participantId], reason }] },
        [...people, odd],
        CTX,
      ),
    ).toMatchObject({ ok: false, error: expect.stringContaining('no_shared_slot') });
  });
});
