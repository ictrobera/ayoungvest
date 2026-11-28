-- CreateEnum
CREATE TYPE "ModerationHiddenBy" AS ENUM ('moderation', 'account_restriction');

-- CreateEnum
CREATE TYPE "ModerationQueue" AS ENUM ('moderation', 'curation', 'admin');

-- CreateEnum
CREATE TYPE "ModerationCaseStatus" AS ENUM ('open', 'resolved');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('pending', 'actioned', 'no_violation', 'rejected_abusive');

-- CreateEnum
CREATE TYPE "AppealStatus" AS ENUM ('open', 'upheld', 'overturned');

-- CreateEnum
CREATE TYPE "IpBlockScope" AS ENUM ('search');

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "hidden_by" "ModerationHiddenBy",
ADD COLUMN     "moderation_status" "ModerationStatus" NOT NULL DEFAULT 'visible';

-- AlterTable
ALTER TABLE "connections" ADD COLUMN     "note_status" "ModerationStatus" NOT NULL DEFAULT 'visible';

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "hidden_by" "ModerationHiddenBy";

-- AlterTable
ALTER TABLE "project_join_requests" ADD COLUMN     "decline_note_status" "ModerationStatus" NOT NULL DEFAULT 'visible',
ADD COLUMN     "message_status" "ModerationStatus" NOT NULL DEFAULT 'visible';

-- AlterTable
ALTER TABLE "posts" ADD COLUMN     "hidden_by" "ModerationHiddenBy";

-- AlterTable
ALTER TABLE "project_updates" ADD COLUMN     "hidden_by" "ModerationHiddenBy";

-- AlterTable
ALTER TABLE "comments" ADD COLUMN     "hidden_by" "ModerationHiddenBy";

-- CreateTable
CREATE TABLE "moderation_cases" (
    "id" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "target_owner_id" TEXT,
    "queue" "ModerationQueue" NOT NULL,
    "status" "ModerationCaseStatus" NOT NULL DEFAULT 'open',
    "urgent" BOOLEAN NOT NULL DEFAULT false,
    "report_count" INTEGER NOT NULL DEFAULT 0,
    "distinct_reporter_count" INTEGER NOT NULL DEFAULT 0,
    "review_due_at" TIMESTAMP(3),
    "opened_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "resolved_by" TEXT,
    "active_key" TEXT,

    CONSTRAINT "moderation_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "case_snapshots" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "title" TEXT,
    "text" TEXT NOT NULL,
    "links" JSONB NOT NULL DEFAULT '[]',
    "images" JSONB NOT NULL DEFAULT '[]',
    "content_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "case_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "reporter_id" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_actions" (
    "id" TEXT NOT NULL,
    "case_id" TEXT,
    "actor_id" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "subject_user_id" TEXT,
    "subject_role" TEXT,
    "reason" TEXT NOT NULL,
    "reason_code" TEXT,
    "reason_category" TEXT,
    "expires_at" TIMESTAMP(3),
    "suggestion_override_reason" TEXT,
    "reversed_by_appeal_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "moderation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appeals" (
    "id" TEXT NOT NULL,
    "action_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "AppealStatus" NOT NULL DEFAULT 'open',
    "decided_by" TEXT,
    "decision_reason" TEXT,
    "self_review" BOOLEAN NOT NULL DEFAULT false,
    "review_due_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "decided_at" TIMESTAMP(3),

    CONSTRAINT "appeals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appeal_tokens" (
    "id" TEXT NOT NULL,
    "action_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),

    CONSTRAINT "appeal_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_search_restrictions" (
    "user_id" TEXT NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_search_restrictions_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "ip_blocks" (
    "ip_hash" TEXT NOT NULL,
    "scope" "IpBlockScope" NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ip_blocks_pkey" PRIMARY KEY ("ip_hash","scope")
);

-- CreateIndex
CREATE UNIQUE INDEX "moderation_cases_active_key_key" ON "moderation_cases"("active_key");

-- CreateIndex
CREATE INDEX "moderation_cases_queue_status_urgent_opened_at_idx" ON "moderation_cases"("queue", "status", "urgent", "opened_at");

-- CreateIndex
CREATE INDEX "moderation_cases_target_type_target_id_idx" ON "moderation_cases"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "moderation_cases_target_owner_id_idx" ON "moderation_cases"("target_owner_id");

-- CreateIndex
CREATE INDEX "case_snapshots_case_id_created_at_idx" ON "case_snapshots"("case_id", "created_at");

-- CreateIndex
CREATE INDEX "reports_reporter_id_created_at_idx" ON "reports"("reporter_id", "created_at");

-- CreateIndex
CREATE INDEX "reports_case_id_idx" ON "reports"("case_id");

-- CreateIndex
CREATE UNIQUE INDEX "reports_reporter_id_target_type_target_id_key" ON "reports"("reporter_id", "target_type", "target_id");

-- CreateIndex
CREATE INDEX "moderation_actions_subject_user_id_created_at_idx" ON "moderation_actions"("subject_user_id", "created_at");

-- CreateIndex
CREATE INDEX "moderation_actions_target_type_target_id_idx" ON "moderation_actions"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "moderation_actions_case_id_idx" ON "moderation_actions"("case_id");

-- CreateIndex
CREATE UNIQUE INDEX "appeals_action_id_key" ON "appeals"("action_id");

-- CreateIndex
CREATE INDEX "appeals_status_review_due_at_idx" ON "appeals"("status", "review_due_at");

-- CreateIndex
CREATE INDEX "appeals_user_id_idx" ON "appeals"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "appeal_tokens_token_hash_key" ON "appeal_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "appeal_tokens_action_id_idx" ON "appeal_tokens"("action_id");

-- CreateIndex
CREATE INDEX "user_search_restrictions_until_idx" ON "user_search_restrictions"("until");

-- CreateIndex
CREATE INDEX "ip_blocks_until_idx" ON "ip_blocks"("until");

-- AddForeignKey
ALTER TABLE "case_snapshots" ADD CONSTRAINT "case_snapshots_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "moderation_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "moderation_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "moderation_cases"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_action_id_fkey" FOREIGN KEY ("action_id") REFERENCES "moderation_actions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appeal_tokens" ADD CONSTRAINT "appeal_tokens_action_id_fkey" FOREIGN KEY ("action_id") REFERENCES "moderation_actions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

