# People search on MySQL (PORT-01)

The same rules and order as people-search.pg.ts (eligibility, blocks, filters, word matches before typo matches, the daily shuffle), with the keyword matching of keyword.mysql.ts; every value a bound parameter.

The MySQL form was built and tested in Y3 (D-656 to D-660) and removed in Y11 (D-684), when
production settled on PostgreSQL (D-678). To bring it back: `git show 72e35f3:apps/api/src/modules/search/infrastructure/people-search.mysql.ts`.
