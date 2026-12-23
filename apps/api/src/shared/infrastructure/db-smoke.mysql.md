# The database smoke check on MySQL (PORT-01)

The login from `CURRENT_USER()` and the client host from `USER()`: on Yegara the database is on the same machine (D-653), so the check asked for a local connection where PostgreSQL asks for SSL; audit rows protected by the triggers of D-651 instead of grants.

The MySQL form was built and tested in Y3 (D-656 to D-660) and removed in Y11 (D-684), when
production settled on PostgreSQL (D-678). To bring it back: `git show 72e35f3:apps/api/src/shared/infrastructure/db-smoke.mysql.ts`.
