# Keyword and typo matching on MySQL (PORT-01)

The text stored as its words split at joiners, one space apart, so every query word must start a word in it (as `'word':*`); a typo match when at least 60% of the query's padded trigrams are in the text (keyword-terms.ts, as keyword.pg.ts counts them); ranked by `MATCH … AGAINST` in boolean mode on a FULLTEXT `ngram` index. Bound parameters only.

The MySQL form was built and tested in Y3 (D-656 to D-660) and removed in Y11 (D-684), when
production settled on PostgreSQL (D-678). To bring it back: `git show 72e35f3:apps/api/src/modules/search/infrastructure/keyword.mysql.ts`.
