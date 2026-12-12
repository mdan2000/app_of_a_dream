-- Demo mode: the scripted run and its timeline (additive).
CREATE TABLE "demo_run" (
    "run_id" TEXT NOT NULL,
    "step" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "demo_run_pkey" PRIMARY KEY ("run_id")
);

CREATE TABLE "demo_event" (
    "event_id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    CONSTRAINT "demo_event_pkey" PRIMARY KEY ("event_id")
);

CREATE INDEX "demo_event_run_id_at_idx" ON "demo_event"("run_id", "at");

ALTER TABLE "demo_event" ADD CONSTRAINT "demo_event_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "demo_run"("run_id") ON DELETE CASCADE ON UPDATE CASCADE;
