-- PP1.9-S01: search index. PP1.14-Y8 (D-678): no pg_trgm. Yegara's PostgreSQL has no contrib
-- package, so the extension and its two trigram indexes are gone from here; the API counts
-- trigrams itself (keyword.pg.ts). Databases that ran the old form lose the indexes in 0022.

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
CREATE INDEX "search_documents_entity_type_sort_newest_idx" ON "search_documents"("entity_type", "sort_newest");

-- CreateIndex
CREATE INDEX "search_documents_entity_type_sort_active_idx" ON "search_documents"("entity_type", "sort_active");

-- CreateIndex
CREATE INDEX "search_documents_entity_type_sort_followed_idx" ON "search_documents"("entity_type", "sort_followed");

