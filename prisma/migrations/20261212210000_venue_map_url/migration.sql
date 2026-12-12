-- My-meetings plan step 1: a venue's own place link (nullable; additive).
ALTER TABLE "venue" ADD COLUMN     "map_url" TEXT;
