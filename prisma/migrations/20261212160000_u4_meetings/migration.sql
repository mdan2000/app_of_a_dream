-- U4 Meetings (additive): cancelled tickets and the participant's response to an invitation.

-- AlterEnum
ALTER TYPE "TicketStatus" ADD VALUE 'cancelled';

-- CreateEnum
CREATE TYPE "InvitationResponse" AS ENUM ('yes', 'no');

-- AlterTable
ALTER TABLE "invitation" ADD COLUMN     "response" "InvitationResponse",
ADD COLUMN     "responded_at" TIMESTAMP(3);
