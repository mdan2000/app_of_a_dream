/**
 * C1 table registry. Every shared table is listed here, children before parents, so a reset
 * can truncate in this order (reverse FK order) and then load the dataset.
 * A table that is listed but not yet created is added by its owning unit's migration.
 */
export type UnitId = 'U1' | 'U2' | 'U3' | 'U4' | 'U5' | 'U6' | 'U7' | 'Demo';

export interface RegisteredTable {
  readonly name: string;
  readonly owner: UnitId;
  readonly key: string;
  /** Tables this one has foreign keys to (C1 `fk`). */
  readonly references: readonly string[];
  /** Kept by the demo reset (not truncated). */
  readonly keptOnReset: boolean;
}

export const tableRegistry: readonly RegisteredTable[] = [
  // Demo mode only (DEMO_MODE=true): the scripted run and its timeline.
  {
    name: 'demo_event',
    owner: 'Demo',
    key: 'event_id',
    references: ['demo_run'],
    keptOnReset: false,
  },
  { name: 'demo_run', owner: 'Demo', key: 'run_id', references: [], keptOnReset: false },
  {
    name: 'delivery_record',
    owner: 'U7',
    key: 'delivery_id',
    references: ['invitation'],
    keptOnReset: false,
  },
  {
    name: 'invitation',
    owner: 'U4',
    key: 'invitation_id',
    references: ['meeting_ticket', 'participant'],
    keptOnReset: false,
  },
  {
    name: 'meeting_ticket',
    owner: 'U4',
    key: 'ticket_id',
    references: ['match_group', 'venue'],
    keptOnReset: false,
  },
  {
    name: 'pool_entry',
    owner: 'U3',
    key: 'pool_entry_id',
    references: ['participant'],
    keptOnReset: false,
  },
  {
    name: 'match_group',
    owner: 'U3',
    key: 'group_id',
    references: ['matching_round'],
    keptOnReset: false,
  },
  { name: 'matching_round', owner: 'U3', key: 'round_id', references: [], keptOnReset: false },
  {
    name: 'agent_outbox',
    owner: 'U6',
    key: 'outbox_id',
    references: ['agent_link'],
    keptOnReset: false,
  },
  {
    name: 'agent_link',
    owner: 'U6',
    key: 'link_code',
    references: ['participant'],
    keptOnReset: false,
  },
  {
    name: 'chat_conversation',
    owner: 'U2',
    key: 'conversation_id',
    references: ['participant'],
    keptOnReset: false,
  },
  { name: 'venue', owner: 'U4', key: 'venue_id', references: [], keptOnReset: false },
  { name: 'dataset', owner: 'U5', key: 'dataset_name', references: [], keptOnReset: false },
  { name: 'approver_account', owner: 'U1', key: 'email', references: [], keptOnReset: false },
  { name: 'participant', owner: 'U1', key: 'participant_id', references: [], keptOnReset: false },
  { name: 'llm_call', owner: 'U1', key: 'id', references: [], keptOnReset: true },
];
