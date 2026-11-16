-- PP1.9-S01: search index (pg_trgm for trigram matching, incl. Ethiopic).
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateEnum
CREATE TYPE "SearchEntityType" AS ENUM ('profile', 'project');

-- CreateEnum
CREATE TYPE "SearchAudience" AS ENUM ('public', 'members');

-- CreateTable
CREATE TABLE "search_documents" (
    "entity_type" "SearchEntityType" NOT NULL,
    "entity_id" TEXT NOT NULL,
    "audience" "SearchAudience" NOT NULL,
    "public_text" TEXT NOT NULL DEFAULT '',
    "member_text" TEXT NOT NULL DEFAULT '',
    "tsv_public" tsvector,
    "tsv_member" tsvector,
    "sort_newest" TIMESTAMP(3),
    "sort_active" TIMESTAMP(3),
    "sort_followed" INTEGER NOT NULL DEFAULT 0,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "search_documents_pkey" PRIMARY KEY ("entity_type","entity_id")
);

-- CreateIndex
CREATE INDEX "search_documents_tsv_public_idx" ON "search_documents" USING GIN ("tsv_public");

-- CreateIndex
CREATE INDEX "search_documents_tsv_member_idx" ON "search_documents" USING GIN ("tsv_member");

-- CreateIndex
CREATE INDEX "search_documents_public_text_idx" ON "search_documents" USING GIN ("public_text" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "search_documents_member_text_idx" ON "search_documents" USING GIN ("member_text" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "search_documents_entity_type_sort_newest_idx" ON "search_documents"("entity_type", "sort_newest");

-- CreateIndex
CREATE INDEX "search_documents_entity_type_sort_active_idx" ON "search_documents"("entity_type", "sort_active");

-- CreateIndex
CREATE INDEX "search_documents_entity_type_sort_followed_idx" ON "search_documents"("entity_type", "sort_followed");

