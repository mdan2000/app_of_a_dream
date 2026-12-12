import { describe, expect, it } from 'vitest';
import { tableRegistry } from '@/contracts/tables';

const C1_TABLES = [
  'participant',
  'approver_account',
  'chat_conversation',
  'agent_link',
  'agent_outbox',
  'venue',
  'matching_round',
  'match_group',
  'pool_entry',
  'meeting_ticket',
  'invitation',
  'delivery_record',
  'dataset',
];

describe('C1 table registry (src/contracts/tables.ts)', () => {
  it('lists every C1 table', () => {
    const names = tableRegistry.map((t) => t.name);
    for (const table of C1_TABLES) expect(names).toContain(table);
    expect(new Set(names).size).toBe(names.length);
  });

  it('also registers llm_call (u1, kept by the demo reset)', () => {
    const llm = tableRegistry.find((t) => t.name === 'llm_call');
    expect(llm).toMatchObject({ owner: 'U1', keptOnReset: true });
  });

  it('is in reverse-FK-safe order: every table comes before the tables it references', () => {
    const position = new Map(tableRegistry.map((t, i) => [t.name, i]));
    for (const table of tableRegistry) {
      for (const ref of table.references) {
        expect(position.has(ref)).toBe(true);
        expect(position.get(ref)!).toBeGreaterThan(position.get(table.name)!);
      }
    }
  });

  it('records the C1 owner and key of each table', () => {
    expect(tableRegistry.find((t) => t.name === 'meeting_ticket')).toMatchObject({
      owner: 'U4',
      key: 'ticket_id',
      references: ['match_group', 'venue'],
    });
  });
});
