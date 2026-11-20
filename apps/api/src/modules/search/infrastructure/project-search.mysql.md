# Project search on MySQL (PP1.9-S06, PORT-01)

`project-search.pg.ts` uses `to_tsquery('simple', 'word':*)` and the trigram `<%` operator on the
column for the reader's audience. On MySQL 8 (table in `search-documents.mysql.md`):

- **Keyword:** `MATCH(d.public_text) AGAINST (? IN BOOLEAN MODE)` for visitors and
  `MATCH(d.member_text) …` for members, each word as `+word*`; rank with the same expression.
- **Audience:** visitors add `d.audience = 'public'`; members don't. Owners in a block with the
  member: `p.owner_id NOT IN (…)`.
- **Filters:** the same columns and `EXISTS` sub-queries on `project_tags` and `project_skills`;
  `ANY(array)` becomes `IN (…)`.
- **Keyset paging:** `ORDER BY key DESC, d.entity_id` with
  `(key < ? OR (key = ? AND d.entity_id > ?))`, where the key is
  `COALESCE(UNIX_TIMESTAMP(sort_newest), 0)` (or `sort_active`, or `sort_followed`).
- **Relevance paging and the 500 cap:** `LIMIT/OFFSET` and a capped `COUNT(*)` sub-query.
