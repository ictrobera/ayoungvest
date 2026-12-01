-- CreateEnum
CREATE TYPE "DataExportStatus" AS ENUM ('queued', 'running', 'ready', 'failed', 'expired');

-- CreateEnum
CREATE TYPE "DataSubjectRequestType" AS ENUM ('restrict', 'object', 'correct', 'access', 'erase', 'other');

-- CreateEnum
CREATE TYPE "DataSubjectRequestStatus" AS ENUM ('open', 'in_progress', 'completed', 'rejected');

-- CreateEnum
CREATE TYPE "AccountDeletionStatus" AS ENUM ('requested', 'scheduled', 'cancelled', 'purged');

-- CreateTable
CREATE TABLE "data_exports" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" "DataExportStatus" NOT NULL DEFAULT 'queued',
    "storage_key" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL,
    "ready_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "data_exports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_export_downloads" (
    "id" TEXT NOT NULL,
    "export_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "data_export_downloads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_subject_requests" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "type" "DataSubjectRequestType" NOT NULL,
    "details" TEXT NOT NULL,
    "status" "DataSubjectRequestStatus" NOT NULL DEFAULT 'open',
    "due_at" TIMESTAMP(3) NOT NULL,
    "handled_by" TEXT,
    "resolution" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "data_subject_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_deletions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" "AccountDeletionStatus" NOT NULL DEFAULT 'requested',
    "requested_at" TIMESTAMP(3) NOT NULL,
    "confirmed_at" TIMESTAMP(3),
    "purge_after" TIMESTAMP(3),
    "cancel_token_hash" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "reminder_sent_at" TIMESTAMP(3),
    "purged_at" TIMESTAMP(3),
    "selection" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "account_deletions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_processing_restrictions" (
    "user_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "applied_by" TEXT NOT NULL,
    "applied_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_processing_restrictions_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "retention_review_runs" (
    "id" TEXT NOT NULL,
    "ran_at" TIMESTAMP(3) NOT NULL,
    "moderation_count" INTEGER NOT NULL,
    "audit_count" INTEGER NOT NULL,

    CONSTRAINT "retention_review_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "data_exports_user_id_requested_at_idx" ON "data_exports"("user_id", "requested_at");

-- CreateIndex
CREATE INDEX "data_exports_status_expires_at_idx" ON "data_exports"("status", "expires_at");

-- CreateIndex
CREATE INDEX "data_export_downloads_export_id_idx" ON "data_export_downloads"("export_id");

-- CreateIndex
CREATE INDEX "data_subject_requests_status_due_at_idx" ON "data_subject_requests"("status", "due_at");

-- CreateIndex
CREATE INDEX "data_subject_requests_user_id_idx" ON "data_subject_requests"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "account_deletions_cancel_token_hash_key" ON "account_deletions"("cancel_token_hash");

-- CreateIndex
CREATE INDEX "account_deletions_user_id_idx" ON "account_deletions"("user_id");

-- CreateIndex
CREATE INDEX "account_deletions_status_purge_after_idx" ON "account_deletions"("status", "purge_after");

-- CreateIndex
CREATE INDEX "retention_review_runs_ran_at_idx" ON "retention_review_runs"("ran_at");

