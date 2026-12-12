-- Meetings manage (additive): who cancelled a meeting and when, when an invitation's meeting
-- last changed (S5 "Meeting updated"), and members the approver removed.
-- Generated with: npx prisma migrate diff --from-schema-datamodel <previous schema> --to-schema-datamodel prisma/schema.prisma --script

-- CreateEnum
CREATE TYPE "CancelledBy" AS ENUM ('approver', 'too_few');

-- AlterTable
ALTER TABLE "meeting_ticket" ADD COLUMN     "cancelled_at" TIMESTAMP(3),
ADD COLUMN     "cancelled_by" "CancelledBy";

-- AlterTable
ALTER TABLE "invitation" ADD COLUMN     "removed_at" TIMESTAMP(3),
ADD COLUMN     "updated_at" TIMESTAMP(3);

