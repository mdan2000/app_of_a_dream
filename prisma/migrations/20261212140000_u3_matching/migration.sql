-- U3 Matching (additive): match_group.status and round_id, matching_round, pool_entry.
-- Generated with: npx prisma migrate diff --from-schema-datamodel <previous schema> --to-schema-datamodel prisma/schema.prisma --script

-- CreateEnum
CREATE TYPE "GroupStatus" AS ENUM ('pending', 'approved', 'cancelled');

-- CreateEnum
CREATE TYPE "PoolStatus" AS ENUM ('waiting', 'not_this_round');

-- CreateEnum
CREATE TYPE "RoundTrigger" AS ENUM ('auto', 'manual');

-- CreateEnum
CREATE TYPE "RoundStatus" AS ENUM ('running', 'finished', 'failed');

-- AlterTable
ALTER TABLE "match_group" ADD COLUMN     "round_id" TEXT,
ADD COLUMN     "status" "GroupStatus" NOT NULL DEFAULT 'pending';

-- CreateTable
CREATE TABLE "matching_round" (
    "round_id" TEXT NOT NULL,
    "city" "City" NOT NULL,
    "trigger" "RoundTrigger" NOT NULL,
    "status" "RoundStatus" NOT NULL DEFAULT 'running',
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "eligible" INTEGER NOT NULL DEFAULT 0,
    "placed" INTEGER NOT NULL DEFAULT 0,
    "not_placed" JSONB NOT NULL DEFAULT '[]',
    "used_fallback" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "matching_round_pkey" PRIMARY KEY ("round_id")
);

-- CreateTable
CREATE TABLE "pool_entry" (
    "pool_entry_id" TEXT NOT NULL,
    "participant_id" TEXT NOT NULL,
    "city" "City" NOT NULL,
    "rounds_missed" INTEGER NOT NULL DEFAULT 0,
    "status" "PoolStatus" NOT NULL DEFAULT 'waiting',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pool_entry_pkey" PRIMARY KEY ("pool_entry_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pool_entry_participant_id_key" ON "pool_entry"("participant_id");

-- AddForeignKey
ALTER TABLE "match_group" ADD CONSTRAINT "match_group_round_id_fkey" FOREIGN KEY ("round_id") REFERENCES "matching_round"("round_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pool_entry" ADD CONSTRAINT "pool_entry_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participant"("participant_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AC4.1.2: at most one running round per city. Written by hand: Prisma's schema language cannot
-- express a partial index, so it is not in schema.prisma (prisma migrate diff will not list it).
CREATE UNIQUE INDEX "matching_round_one_running_per_city" ON "matching_round"("city") WHERE "status" = 'running';
