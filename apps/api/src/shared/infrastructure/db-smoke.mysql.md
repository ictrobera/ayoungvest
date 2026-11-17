# Smoke-check queries on MySQL (D-386, PORT-01)

`db-smoke.pg.ts` reads PostgreSQL system views. On MySQL 8:

- **Login:** `SELECT CURRENT_USER()` (returns `user@host`; compare the part before `@`).
- **SSL:** `SHOW STATUS LIKE 'Ssl_cipher'` (a non-empty value means the connection is encrypted).
- **Audit rows protected:** check that `SHOW GRANTS FOR CURRENT_USER()` has no `UPDATE` or `DELETE`
  on `audit_events`.
