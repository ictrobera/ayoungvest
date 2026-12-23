# The health probe on MySQL (PORT-01)

The same query as db.probe.pg.ts; only the file was separate.

The MySQL form was built and tested in Y3 (D-656 to D-660) and removed in Y11 (D-684), when
production settled on PostgreSQL (D-678). To bring it back: `git show 72e35f3:apps/api/src/modules/health/infrastructure/db.probe.mysql.ts`.
