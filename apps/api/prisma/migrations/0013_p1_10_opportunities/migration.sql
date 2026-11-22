-- CreateEnum
CREATE TYPE "OpportunityStatus" AS ENUM ('draft', 'open', 'closed', 'archived');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('verified', 'unverified');

-- CreateEnum
CREATE TYPE "OpportunityReviewState" AS ENUM ('normal', 'under_review');

-- CreateEnum
CREATE TYPE "PermittedUse" AS ENUM ('link_and_summary', 'full_text_permitted', 'unknown', 'not_permitted');

-- CreateEnum
CREATE TYPE "OpportunityTagKind" AS ENUM ('geography', 'sector', 'stage');

-- CreateEnum
CREATE TYPE "SpotCheckResult" AS ENUM ('pass', 'fail');

-- AlterEnum
ALTER TYPE "SearchEntityType" ADD VALUE 'opportunity';

-- CreateTable
CREATE TABLE "opportunity_sources" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "permitted_use" "PermittedUse" NOT NULL DEFAULT 'unknown',
    "terms_url" TEXT,
    "terms_note" TEXT,
    "terms_checked_at" DATE,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "opportunity_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opportunity_source_domains" (
    "domain" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,

    CONSTRAINT "opportunity_source_domains_pkey" PRIMARY KEY ("domain")
);

-- CreateTable
CREATE TABLE "opportunities" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "organization_name" TEXT NOT NULL,
    "organization_id" TEXT,
    "type" TEXT NOT NULL,
    "source_id" TEXT,
    "source_url" TEXT NOT NULL,
    "source_url_normalized" TEXT NOT NULL,
    "application_url" TEXT,
    "description" TEXT,
    "eligibility" TEXT,
    "benefits" TEXT,
    "requirements" TEXT,
    "deadline_at" TIMESTAMP(3),
    "deadline_timezone" TEXT,
    "deadline_date_only" BOOLEAN NOT NULL DEFAULT false,
    "is_rolling" BOOLEAN NOT NULL DEFAULT false,
    "publication_date" DATE,
    "verification_status" "VerificationStatus" NOT NULL DEFAULT 'unverified',
    "verified_at" TIMESTAMP(3),
    "verified_by" TEXT,
    "status" "OpportunityStatus" NOT NULL DEFAULT 'draft',
    "review_state" "OpportunityReviewState" NOT NULL DEFAULT 'normal',
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "hidden_reason" TEXT,
    "hidden_at" TIMESTAMP(3),
    "hidden_by" TEXT,
    "unconfirmed_fields" JSONB NOT NULL DEFAULT '[]',
    "last_checked_at" TIMESTAMP(3) NOT NULL,
    "last_checked_by" TEXT NOT NULL,
    "closed_at" TIMESTAMP(3),
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "opportunities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opportunity_verifications" (
    "id" TEXT NOT NULL,
    "opportunity_id" TEXT NOT NULL,
    "curator_id" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,
    "spot_check_result" "SpotCheckResult",
    "spot_checked_by" TEXT,
    "spot_checked_at" TIMESTAMP(3),

    CONSTRAINT "opportunity_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "opportunity_tags" (
    "opportunity_id" TEXT NOT NULL,
    "kind" "OpportunityTagKind" NOT NULL,
    "code" TEXT NOT NULL,

    CONSTRAINT "opportunity_tags_pkey" PRIMARY KEY ("opportunity_id","kind","code")
);

-- CreateTable
CREATE TABLE "saved_opportunities" (
    "user_id" TEXT NOT NULL,
    "opportunity_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saved_opportunities_pkey" PRIMARY KEY ("user_id","opportunity_id")
);

-- CreateIndex
CREATE INDEX "opportunity_source_domains_source_id_idx" ON "opportunity_source_domains"("source_id");

-- CreateIndex
CREATE INDEX "opportunities_status_deadline_at_idx" ON "opportunities"("status", "deadline_at");

-- CreateIndex
CREATE INDEX "opportunities_type_idx" ON "opportunities"("type");

-- CreateIndex
CREATE INDEX "opportunities_source_url_normalized_status_idx" ON "opportunities"("source_url_normalized", "status");

-- CreateIndex
CREATE INDEX "opportunities_hidden_review_state_idx" ON "opportunities"("hidden", "review_state");

-- CreateIndex
CREATE INDEX "opportunities_source_id_idx" ON "opportunities"("source_id");

-- CreateIndex
CREATE INDEX "opportunity_verifications_opportunity_id_created_at_idx" ON "opportunity_verifications"("opportunity_id", "created_at");

-- CreateIndex
CREATE INDEX "opportunity_verifications_curator_id_created_at_idx" ON "opportunity_verifications"("curator_id", "created_at");

-- CreateIndex
CREATE INDEX "opportunity_tags_kind_code_idx" ON "opportunity_tags"("kind", "code");

-- CreateIndex
CREATE INDEX "saved_opportunities_user_id_created_at_idx" ON "saved_opportunities"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "opportunity_source_domains" ADD CONSTRAINT "opportunity_source_domains_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "opportunity_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "opportunity_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_verifications" ADD CONSTRAINT "opportunity_verifications_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "opportunity_tags" ADD CONSTRAINT "opportunity_tags_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_opportunities" ADD CONSTRAINT "saved_opportunities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_opportunities" ADD CONSTRAINT "saved_opportunities_opportunity_id_fkey" FOREIGN KEY ("opportunity_id") REFERENCES "opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
