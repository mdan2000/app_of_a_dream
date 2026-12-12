import { randomUUID } from 'node:crypto';
import { NotFound } from '@/lib/errors';
import type { AgentGatewayStore, LinkUpdate, NewLink } from '@/modules/agent-gateway/store';
import type { AgentLink, InvitationContent, OutboxItem } from '@/modules/agent-gateway/types';

const copyLink = (link: AgentLink): AgentLink => ({
  ...link,
  missingFields: [...link.missingFields],
  defaultedFields: [...link.defaultedFields],
});
const copyItem = (item: OutboxItem): OutboxItem => ({ ...item, content: { ...item.content } });

/** In-memory AgentGatewayStore for fast unit runs (same behaviour as the Prisma store). */
export class MemoryAgentStore implements AgentGatewayStore {
  readonly links: AgentLink[] = [];
  readonly outbox: OutboxItem[] = [];
  private clock = 0;

  async replaceLink(link: NewLink) {
    if (this.links.some((l) => l.linkCode === link.linkCode)) return null;
    for (const other of this.links) {
      if (other.participantId === link.participantId && other.status !== 'expired') {
        other.status = 'expired';
      }
    }
    const row: AgentLink = {
      ...link,
      status: 'waiting',
      missingFields: [],
      defaultedFields: [],
      connectedAt: null,
    };
    this.links.push(row);
    return copyLink(row);
  }

  async findLink(linkCode: string) {
    const row = this.links.find((l) => l.linkCode === linkCode);
    return row ? copyLink(row) : null;
  }

  async latestLink(participantId: string) {
    const mine = this.links.filter((l) => l.participantId === participantId);
    const row = mine.filter((l) => l.status !== 'expired').at(-1) ?? mine.at(-1);
    return row ? copyLink(row) : null;
  }

  async updateLink(linkCode: string, update: LinkUpdate) {
    const row = this.links.find((l) => l.linkCode === linkCode);
    if (!row) throw new NotFound('Link not found');
    if (row.status === 'expired') return null;
    Object.assign(
      row,
      Object.fromEntries(Object.entries(update).filter(([, v]) => v !== undefined)),
    );
    return copyLink(row);
  }

  async enqueue(linkCode: string, invitationId: string, content: InvitationContent) {
    const existing = this.outbox.find(
      (o) => o.linkCode === linkCode && o.invitationId === invitationId,
    );
    if (existing) return copyItem(existing);
    this.clock += 1;
    const item: OutboxItem = {
      outboxId: randomUUID(),
      linkCode,
      invitationId,
      content: { ...content },
      status: 'queued',
      createdAt: new Date(this.clock),
      deliveredAt: null,
    };
    this.outbox.push(item);
    return copyItem(item);
  }

  async takeQueued(linkCode: string, at: Date) {
    const queued = this.outbox.filter((o) => o.linkCode === linkCode && o.status === 'queued');
    for (const item of queued) {
      item.status = 'delivered';
      item.deliveredAt = at;
    }
    return queued.map(copyItem);
  }
}
