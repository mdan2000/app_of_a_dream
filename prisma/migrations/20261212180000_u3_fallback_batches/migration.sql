-- U3 Claude grouping fix (additive): per round, how many batches went to Claude and how many fell back.
-- Generated with: npx prisma migrate diff --from-schema-datamodel <previous schema> --to-schema-datamodel prisma/schema.prisma --script

-- AlterTable
ALTER TABLE "matching_round" ADD COLUMN     "batches" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "fallback_batches" INTEGER NOT NULL DEFAULT 0;
