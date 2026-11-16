-- CreateTable
CREATE TABLE "search_abuse_events" (
    "id" TEXT NOT NULL,
    "subject_key" TEXT NOT NULL,
    "user_id" TEXT,
    "ip_hash" TEXT,
    "tier" TEXT NOT NULL,
    "hits" INTEGER NOT NULL DEFAULT 1,
    "window_start" TIMESTAMP(3) NOT NULL,
    "last_hit_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "search_abuse_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "search_abuse_events_last_hit_at_id_idx" ON "search_abuse_events"("last_hit_at", "id");

-- CreateIndex
CREATE INDEX "search_abuse_events_window_start_idx" ON "search_abuse_events"("window_start");

-- CreateIndex
CREATE UNIQUE INDEX "search_abuse_events_subject_key_window_start_key" ON "search_abuse_events"("subject_key", "window_start");

