import { normalizeSearchText } from '@ayoungvest/shared';

import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { SearchDocument } from '../application/documents.js';
import type { EntityType, SearchStore, SortKeyRefresh } from '../application/search-indexer.js';

// The search index in PostgreSQL (PP1.9-S01). Raw SQL because Prisma can't write tsvector columns;
// it follows rule 4 (MySQL note in search-documents.mysql.md). Values are bound parameters
// (tagged templates), never concatenated. The `simple` configuration keeps every word as it is
// (no stemming), so Ethiopic and names match exactly. The text is stored through
// normalizeSearchText (the Hub's wasn't before), so the trigram count of partial and misspelt
// words (keyword.pg.ts, no pg_trgm: D-678) compares it byte for byte with the normalized query.
// Enum values are cast to their PostgreSQL types.

export const searchDocumentsPg = (prisma: PrismaClient): SearchStore & SortKeyRefresh => ({
  async upsert(doc: SearchDocument, at: Date) {
    const publicText = normalizeSearchText(doc.publicText);
    const memberText = normalizeSearchText(doc.memberText);
    await prisma.$executeRaw`
      INSERT INTO search_documents (
        entity_type, entity_id, audience, public_text, member_text, tsv_public, tsv_member,
        sort_newest, sort_active, sort_followed, archived, updated_at
      ) VALUES (
        ${doc.entityType}::"SearchEntityType", ${doc.entityId}, ${doc.audience}::"SearchAudience",
        ${publicText}, ${memberText},
        to_tsvector('simple', ${publicText}), to_tsvector('simple', ${memberText}),
        ${doc.sortNewest}, ${doc.sortActive}, ${doc.sortFollowed}, ${doc.archived}, ${at}
      )
      ON CONFLICT (entity_type, entity_id) DO UPDATE SET
        audience = EXCLUDED.audience,
        public_text = EXCLUDED.public_text,
        member_text = EXCLUDED.member_text,
        tsv_public = EXCLUDED.tsv_public,
        tsv_member = EXCLUDED.tsv_member,
        sort_newest = EXCLUDED.sort_newest,
        sort_active = EXCLUDED.sort_active,
        sort_followed = EXCLUDED.sort_followed,
        archived = EXCLUDED.archived,
        updated_at = EXCLUDED.updated_at`;
  },
  async remove(entityType: EntityType, entityId: string) {
    await prisma.$executeRaw`
      DELETE FROM search_documents
      WHERE entity_type = ${entityType}::"SearchEntityType" AND entity_id = ${entityId}`;
  },
  /** Copies changed follower counts and last-activity times into project documents (A-3). */
  async refreshSortKeys() {
    return prisma.$executeRaw`
      UPDATE search_documents d
      SET sort_followed = p.followers_count, sort_active = p.last_activity_at
      FROM projects p
      WHERE d.entity_type = 'project'::"SearchEntityType" AND d.entity_id = p.id
        AND (d.sort_followed <> p.followers_count
          OR d.sort_active IS DISTINCT FROM p.last_activity_at)`;
  },
});
