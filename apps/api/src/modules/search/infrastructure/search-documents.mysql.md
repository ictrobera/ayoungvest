# Search index on MySQL (PP1.9-S01, PORT-01)

The PostgreSQL index (`search-documents.pg.ts`, migration `0010_p1_9_search`) uses `pg_trgm`
and `tsvector`. On MySQL 8 the same table works without the tsvector columns:

```sql
CREATE TABLE search_documents (
  entity_type   ENUM('profile', 'project') NOT NULL,
  entity_id     VARCHAR(36)  NOT NULL,
  audience      ENUM('public', 'members') NOT NULL,
  public_text   TEXT NOT NULL,
  member_text   TEXT NOT NULL,
  sort_newest   DATETIME(3) NULL,
  sort_active   DATETIME(3) NULL,
  sort_followed INT NOT NULL DEFAULT 0,
  archived      BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at    DATETIME(3) NOT NULL,
  PRIMARY KEY (entity_type, entity_id),
  FULLTEXT INDEX search_public_text (public_text) WITH PARSER ngram,
  FULLTEXT INDEX search_member_text (member_text) WITH PARSER ngram,
  INDEX search_newest (entity_type, sort_newest),
  INDEX search_active (entity_type, sort_active),
  INDEX search_followed (entity_type, sort_followed)
) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
```

- **Upsert:** `INSERT … ON DUPLICATE KEY UPDATE` with the same columns (no tsvector values).
- **Delete:** the same `DELETE … WHERE entity_type = ? AND entity_id = ?`.
- **Matching (S03, S04):** `MATCH(public_text) AGAINST (? IN BOOLEAN MODE)` (or `member_text`
  for members) replaces `@@ plainto_tsquery('simple', ?)` and the trigram `%` operator; the
  `ngram` parser (token size 2) handles Ethiopic and partial words.
- Normalization (`normalizeSearchText`) runs in the application, so both databases index the
  same text.
