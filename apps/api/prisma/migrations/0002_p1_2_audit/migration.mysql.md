# `0002_p1_2_audit` on MySQL 8 (plan §2.2, PORT-01)

Prisma generates the tables for the MySQL provider from the same schema. Only the hand-written
part needs a MySQL equivalent:

```sql
INSERT INTO audit_chain_head (id, last_seq, last_hash, locked_at)
VALUES (1, 0, REPEAT('0', 64), NULL);

-- MySQL grants are per user, and there is no "revoke one privilege from a grant on all tables":
-- grant table by table instead of on the whole schema.
GRANT SELECT, INSERT ON ayoungvest.audit_events TO 'app_user'@'%';
GRANT SELECT, UPDATE ON ayoungvest.audit_chain_head TO 'app_user'@'%';
```

The head lock (`UPDATE audit_chain_head SET locked_at = ? WHERE id = 1`) takes a row lock in
InnoDB just as it does in PostgreSQL, so the service code is the same.
