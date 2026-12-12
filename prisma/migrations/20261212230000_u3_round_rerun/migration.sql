-- U3 (additive): an automatic trigger that found a round running asks it to run once more.

-- AlterTable
ALTER TABLE "matching_round" ADD COLUMN     "rerun_requested" BOOLEAN NOT NULL DEFAULT false;
