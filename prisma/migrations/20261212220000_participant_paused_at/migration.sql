-- Fairness plan step 8: the person's "Taking a break" switch (nullable; additive).
-- AlterTable
ALTER TABLE "participant" ADD COLUMN     "paused_at" TIMESTAMP(3);

