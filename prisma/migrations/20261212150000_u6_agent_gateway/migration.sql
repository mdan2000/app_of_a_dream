-- U6 Agent gateway (additive): agent_link and agent_outbox with their enums.
-- Generated with: npx prisma migrate diff --from-schema-datamodel <previous schema> --to-schema-datamodel prisma/schema.prisma --script

-- CreateEnum
CREATE TYPE "AgentType" AS ENUM ('muse', 'dots');

-- CreateEnum
CREATE TYPE "AgentLinkStatus" AS ENUM ('waiting', 'connected', 'expired');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('queued', 'delivered');

-- CreateTable
CREATE TABLE "agent_link" (
    "link_code" VARCHAR(8) NOT NULL,
    "participant_id" TEXT NOT NULL,
    "agent_type" "AgentType" NOT NULL,
    "status" "AgentLinkStatus" NOT NULL DEFAULT 'waiting',
    "missing_fields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "connected_at" TIMESTAMP(3),

    CONSTRAINT "agent_link_pkey" PRIMARY KEY ("link_code")
);

-- CreateTable
CREATE TABLE "agent_outbox" (
    "outbox_id" TEXT NOT NULL,
    "link_code" VARCHAR(8) NOT NULL,
    "invitation_id" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "status" "OutboxStatus" NOT NULL DEFAULT 'queued',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delivered_at" TIMESTAMP(3),

    CONSTRAINT "agent_outbox_pkey" PRIMARY KEY ("outbox_id")
);

-- CreateIndex
CREATE INDEX "agent_link_participant_id_created_at_idx" ON "agent_link"("participant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "agent_outbox_link_code_invitation_id_key" ON "agent_outbox"("link_code", "invitation_id");

-- AddForeignKey
ALTER TABLE "agent_link" ADD CONSTRAINT "agent_link_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participant"("participant_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_outbox" ADD CONSTRAINT "agent_outbox_link_code_fkey" FOREIGN KEY ("link_code") REFERENCES "agent_link"("link_code") ON DELETE RESTRICT ON UPDATE CASCADE;

