/** AgentGatewayStore over Postgres (Prisma). U6 writes only agent_link and agent_outbox (C1). */
import type {
  AgentLink as LinkRow,
  AgentOutbox as OutboxRow,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import { isUniqueViolation, withDb } from '@/lib/db';
import type { AgentGatewayStore, LinkUpdate, NewLink } from './store';
import type { AgentLink, InvitationContent, OutboxItem, ProfileField } from './types';

const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

function toLink(row: LinkRow): AgentLink {
  return {
    linkCode: row.linkCode,
    participantId: row.participantId,
    agentType: row.agentType,
    status: row.status,
    missingFields: row.missingFields as ProfileField[],
    defaultedFields: row.defaultedFields as ProfileField[],
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    connectedAt: row.connectedAt,
  };
}

function toItem(row: OutboxRow): OutboxItem {
  return {
    outboxId: row.outboxId,
    linkCode: row.linkCode,
    invitationId: row.invitationId,
    content: row.content as unknown as InvitationContent,
    status: row.status,
    createdAt: row.createdAt,
    deliveredAt: row.deliveredAt,
  };
}

export class PrismaAgentStore implements AgentGatewayStore {
  constructor(private readonly db: PrismaClient) {}

  async replaceLink(link: NewLink): Promise<AgentLink | null> {
    try {
      return await withDb(() =>
        this.db.$transaction(async (tx) => {
          await tx.agentLink.updateMany({
            where: { participantId: link.participantId, status: { not: 'expired' } },
            data: { status: 'expired' },
          });
          return toLink(await tx.agentLink.create({ data: link }));
        }, TX_OPTIONS),
      );
    } catch (error) {
      // The generated code is taken: the transaction rolled back, the caller tries another.
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  async findLink(linkCode: string): Promise<AgentLink | null> {
    const row = await withDb(() => this.db.agentLink.findUnique({ where: { linkCode } }));
    return row ? toLink(row) : null;
  }

  async latestLink(participantId: string): Promise<AgentLink | null> {
    const orderBy = [{ createdAt: 'desc' as const }, { linkCode: 'desc' as const }];
    // Two codes issued in the same millisecond tie on created_at: the live one wins.
    const row = await withDb(
      async () =>
        (await this.db.agentLink.findFirst({
          where: { participantId, status: { not: 'expired' } },
          orderBy,
        })) ?? this.db.agentLink.findFirst({ where: { participantId }, orderBy }),
    );
    return row ? toLink(row) : null;
  }

  async updateLink(linkCode: string, update: LinkUpdate): Promise<AgentLink | null> {
    const { count } = await withDb(() =>
      this.db.agentLink.updateMany({
        where: { linkCode, status: { not: 'expired' } },
        data: update,
      }),
    );
    if (count === 0) return null;
    const row = await withDb(() => this.db.agentLink.findUnique({ where: { linkCode } }));
    return row ? toLink(row) : null;
  }

  async enqueue(
    linkCode: string,
    invitationId: string,
    content: InvitationContent,
  ): Promise<OutboxItem> {
    const row = await withDb(() =>
      this.db.agentOutbox.upsert({
        where: { linkCode_invitationId: { linkCode, invitationId } },
        create: {
          linkCode,
          invitationId,
          content: content as unknown as Prisma.InputJsonValue,
        },
        update: {},
      }),
    );
    return toItem(row);
  }

  async takeQueued(linkCode: string, at: Date): Promise<OutboxItem[]> {
    return withDb(() =>
      this.db.$transaction(async (tx) => {
        const rows = await tx.agentOutbox.findMany({
          where: { linkCode, status: 'queued' },
          orderBy: [{ createdAt: 'asc' }, { outboxId: 'asc' }],
        });
        const taken: OutboxItem[] = [];
        for (const row of rows) {
          // Only the call that flips queued -> delivered returns the item: never delivered twice.
          const { count } = await tx.agentOutbox.updateMany({
            where: { outboxId: row.outboxId, status: 'queued' },
            data: { status: 'delivered', deliveredAt: at },
          });
          if (count === 1) taken.push(toItem({ ...row, status: 'delivered', deliveredAt: at }));
        }
        return taken;
      }, TX_OPTIONS),
    );
  }
}
