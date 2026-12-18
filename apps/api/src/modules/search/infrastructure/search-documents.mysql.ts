import type { PrismaClient } from '../../../shared/infrastructure/prisma.js';
import type { SearchDocument } from '../application/documents.js';
import type { EntityType, SearchStore, SortKeyRefresh } from '../application/search-indexer.js';

import { storedText } from './keyword.mysql.js';

// The search index on MySQL (PP1.14-Y3, D-656): the PostgreSQL index without tsvector columns.
// The text columns feed FULLTEXT ngram indexes (built without stopwords, D-657) and are kept in
// the form keyword.mysql.ts matches. Values are bound parameters.

export const searchDocumentsMysql = (prisma: PrismaClient): SearchStore & SortKeyRefresh => ({
  async upsert(doc: SearchDocument, at: Date) {
    // VALUES() rather than the 8.0.19 row alias: it works on every MySQL 8 and on MariaDB.
    await prisma.$executeRaw`
      INSERT INTO search_documents (
        entity_type, entity_id, audience, public_text, member_text,
        sort_newest, sort_active, sort_followed, archived, updated_at
      ) VALUES (
        ${doc.entityType}, ${doc.entityId}, ${doc.audience},
        ${storedText(doc.publicText)}, ${storedText(doc.memberText)},
        ${doc.sortNewest}, ${doc.sortActive}, ${doc.sortFollowed}, ${doc.archived}, ${at}
      )
      ON DUPLICATE KEY UPDATE
        audience = VALUES(audience),
        public_text = VALUES(public_text),
        member_text = VALUES(member_text),
        sort_newest = VALUES(sort_newest),
        sort_active = VALUES(sort_active),
        sort_followed = VALUES(sort_followed),
        archived = VALUES(archived),
        updated_at = VALUES(updated_at)`;
  },
  async remove(entityType: EntityType, entityId: string) {
    await prisma.$executeRaw`
      DELETE FROM search_documents WHERE entity_type = ${entityType} AND entity_id = ${entityId}`;
  },
  /** Copies changed follower counts and last-activity times into project documents (A-3). */
  async refreshSortKeys() {
    return prisma.$executeRaw`
      UPDATE search_documents d JOIN projects p ON d.entity_id = p.id
      SET d.sort_followed = p.followers_count, d.sort_active = p.last_activity_at
      WHERE d.entity_type = 'project'
        AND (d.sort_followed <> p.followers_count OR NOT (d.sort_active <=> p.last_activity_at))`;
  },
});
