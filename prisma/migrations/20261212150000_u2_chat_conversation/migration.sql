CREATE TABLE "chat_conversation" (
    "conversation_id" TEXT NOT NULL,
    "participant_id" TEXT NOT NULL,
    "messages" JSONB[] DEFAULT ARRAY[]::JSONB[],
    "status" "ProfileStatus" NOT NULL DEFAULT 'incomplete',
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "chat_conversation_pkey" PRIMARY KEY ("conversation_id"),
    CONSTRAINT "chat_conversation_participant_id_fkey" FOREIGN KEY ("participant_id")
      REFERENCES "participant"("participant_id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "chat_conversation_participant_id_key" ON "chat_conversation"("participant_id");
