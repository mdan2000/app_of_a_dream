-- U6 agent answers fix (additive): fields filled with a default after the agent's answer round,
-- shown as estimated on S4/S5.
-- Generated with: npx prisma migrate diff --from-schema-datamodel <previous schema> --to-schema-datamodel prisma/schema.prisma --script

-- AlterTable
ALTER TABLE "agent_link" ADD COLUMN     "defaulted_fields" TEXT[] DEFAULT ARRAY[]::TEXT[];
