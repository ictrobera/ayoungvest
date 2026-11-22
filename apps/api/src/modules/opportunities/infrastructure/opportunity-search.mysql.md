# Hub search on MySQL (PP1.10-S04a, PORT-01)

`opportunity-search.pg.ts` uses `to_tsquery('simple', 'word':*)` and the trigram `<%` operator on
the public text of `search_documents` (table in `../../search/infrastructure/search-documents.mysql.md`).
On MySQL 8:

- **Keyword:** `MATCH(d.public_text) AGAINST (? IN BOOLEAN MODE)`, each word as `+word*`; rank
  with the same expression.
- **Open or closed now:** the same conditions on `o.status`, `o.is_rolling` and `o.deadline_at`
  against a bound "now"; enum casts are dropped (MySQL enums compare as strings).
- **Unconfirmed deadline:** `JSON_CONTAINS(o.unconfirmed_fields, '"deadline"')` instead of `@>`.
- **Filters:** `o.type IN (…)` and `EXISTS` sub-queries on `opportunity_tags`; `ANY(array)`
  becomes `IN (…)`.
- **Order:** the same `ORDER BY` with boolean expressions (MySQL sorts `TRUE` as 1);
  `o.deadline_at IS NULL, o.deadline_at` replaces `NULLS LAST`.
- **Paging and the 500 cap:** `LIMIT/OFFSET` and a capped `COUNT(*)` sub-query.
