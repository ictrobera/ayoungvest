# The search index on MySQL (PORT-01)

The PostgreSQL index without `tsvector` columns: the text columns feed FULLTEXT `ngram` indexes (built without stopwords, D-657), kept in the form keyword.mysql.ts matches; `INSERT … ON DUPLICATE KEY UPDATE` for the upsert.

The MySQL form was built and tested in Y3 (D-656 to D-660) and removed in Y11 (D-684), when
production settled on PostgreSQL (D-678). To bring it back: `git show 72e35f3:apps/api/src/modules/search/infrastructure/search-documents.mysql.ts`.
