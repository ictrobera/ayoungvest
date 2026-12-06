-- CreateTable
CREATE TABLE "jobs" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'default',
    "name" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "dedupe_key" TEXT,
    "run_at" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL,
    "backoff_ms" INTEGER NOT NULL,
    "locked_until" TIMESTAMP(3),
    "last_error" TEXT,
    "done_at" TIMESTAMP(3),
    "failed_at" TIMESTAMP(3),
    "remove_on_complete" BOOLEAN NOT NULL DEFAULT false,
    "keep_failed_sec" INTEGER,
    "purge_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_schedules" (
    "scope" TEXT NOT NULL DEFAULT 'default',
    "name" TEXT NOT NULL,
    "next_run_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_schedules_pkey" PRIMARY KEY ("scope","name")
);

-- CreateIndex
CREATE UNIQUE INDEX "jobs_dedupe_key_key" ON "jobs"("dedupe_key");

-- CreateIndex
CREATE INDEX "jobs_scope_done_at_failed_at_run_at_idx" ON "jobs"("scope", "done_at", "failed_at", "run_at");

-- CreateIndex
CREATE INDEX "jobs_purge_at_idx" ON "jobs"("purge_at");
