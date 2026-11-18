# People search on MySQL (PP1.9-S03, PORT-01)

`people-search.pg.ts` uses PostgreSQL's `to_tsquery('simple', 'word':*)` and the trigram
`<%` operator. On MySQL 8 (with the table in `search-documents.mysql.md`):

- **Keyword:** `MATCH(d.member_text) AGAINST (? IN BOOLEAN MODE)` with each word given as
  `+word*`; the `ngram` parser (token size 2) matches Ethiopic and partial words. Rank with the
  same `MATCH … AGAINST` expression in the `SELECT`.
- **Filters:** the same `EXISTS` sub-queries on `profile_tags`, `profile_skills` and
  `profile_languages`; `ANY(array)` becomes `IN (?, ?, …)`; the language level compares the
  enum's position (`FIELD(proficiency, 'basic', 'conversational', 'fluent', 'native') >= ?`).
  "Open to co-found" is one `EXISTS` with the two kind-and-code pairs joined by `OR`, unchanged.
- **Exclusions:** `d.entity_id NOT IN (…)` for the searcher and blocked people.
- **Paging and the 500 cap:** the same `LIMIT/OFFSET` and a capped `COUNT(*)` sub-query.
