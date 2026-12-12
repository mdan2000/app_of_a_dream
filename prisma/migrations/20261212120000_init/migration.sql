-- CreateEnum
CREATE TYPE "City" AS ENUM ('Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Other');

-- CreateEnum
CREATE TYPE "Slot" AS ENUM ('weekday-morning', 'weekday-afternoon', 'weekday-evening', 'weekend-morning', 'weekend-afternoon', 'weekend-evening');

-- CreateEnum
CREATE TYPE "PreferredGroupSize" AS ENUM ('small', 'medium', 'large');

-- CreateEnum
CREATE TYPE "InvitationChannel" AS ENUM ('app', 'email', 'agent');

-- CreateEnum
CREATE TYPE "ProfileSource" AS ENUM ('chat', 'muse', 'dots', 'import');

-- CreateEnum
CREATE TYPE "ProfileStatus" AS ENUM ('incomplete', 'complete');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('pending', 'approved');

-- CreateTable
CREATE TABLE "participant" (
    "participant_id" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "email" TEXT NOT NULL,
    "city" "City",
    "interests_goals" VARCHAR(2000),
    "help_with" VARCHAR(1000),
    "comfort_level" INTEGER,
    "preferred_group_size" "PreferredGroupSize",
    "free_slots" "Slot"[] DEFAULT ARRAY[]::"Slot"[],
    "budget_max" INTEGER,
    "invitation_channel" "InvitationChannel" NOT NULL DEFAULT 'app',
    "profile_source" "ProfileSource" NOT NULL DEFAULT 'chat',
    "profile_status" "ProfileStatus" NOT NULL DEFAULT 'incomplete',
    "is_simulated" BOOLEAN NOT NULL DEFAULT false,
    "dataset_tag" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "participant_pkey" PRIMARY KEY ("participant_id")
);

-- CreateTable
CREATE TABLE "approver_account" (
    "email" TEXT NOT NULL,
    "display_name" VARCHAR(80) NOT NULL,
    "password_hash" TEXT NOT NULL,

    CONSTRAINT "approver_account_pkey" PRIMARY KEY ("email")
);

-- CreateTable
CREATE TABLE "venue" (
    "venue_id" TEXT NOT NULL,
    "city" "City" NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "host_name" TEXT NOT NULL,
    "price_per_person" INTEGER NOT NULL,

    CONSTRAINT "venue_pkey" PRIMARY KEY ("venue_id")
);

-- CreateTable
CREATE TABLE "match_group" (
    "group_id" TEXT NOT NULL,
    "city" "City" NOT NULL,
    "member_ids" TEXT[],
    "shared_slot" "Slot" NOT NULL,
    "slot_date_time" TIMESTAMP(3) NOT NULL,
    "budget_cap" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "match_group_pkey" PRIMARY KEY ("group_id")
);

-- CreateTable
CREATE TABLE "meeting_ticket" (
    "ticket_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "venue_id" TEXT,
    "status" "TicketStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_at" TIMESTAMP(3),

    CONSTRAINT "meeting_ticket_pkey" PRIMARY KEY ("ticket_id")
);

-- CreateTable
CREATE TABLE "invitation" (
    "invitation_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "participant_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitation_pkey" PRIMARY KEY ("invitation_id")
);

-- CreateTable
CREATE TABLE "llm_call" (
    "id" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "ms" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "llm_call_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "participant_email_key" ON "participant"("email");

-- CreateIndex
CREATE UNIQUE INDEX "invitation_ticket_id_participant_id_key" ON "invitation"("ticket_id", "participant_id");

-- AddForeignKey
ALTER TABLE "meeting_ticket" ADD CONSTRAINT "meeting_ticket_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "match_group"("group_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_ticket" ADD CONSTRAINT "meeting_ticket_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venue"("venue_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "meeting_ticket"("ticket_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participant"("participant_id") ON DELETE RESTRICT ON UPDATE CASCADE;
