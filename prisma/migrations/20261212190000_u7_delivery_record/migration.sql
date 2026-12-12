-- U7 Notifications (additive): the delivery log of invitation copies by email and agent (C5).

-- CreateEnum
CREATE TYPE "DeliveryChannel" AS ENUM ('email', 'agent');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('sent', 'queued', 'failed');

-- CreateTable
CREATE TABLE "delivery_record" (
    "delivery_id" TEXT NOT NULL,
    "invitation_id" TEXT NOT NULL,
    "channel" "DeliveryChannel" NOT NULL,
    "status" "DeliveryStatus" NOT NULL,
    "error" TEXT,
    "provider_message_id" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_record_pkey" PRIMARY KEY ("delivery_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "delivery_record_invitation_id_channel_key" ON "delivery_record"("invitation_id", "channel");

-- AddForeignKey
ALTER TABLE "delivery_record" ADD CONSTRAINT "delivery_record_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "invitation"("invitation_id") ON DELETE RESTRICT ON UPDATE CASCADE;

