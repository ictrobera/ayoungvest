# `db.probe.pg.ts` on MySQL

`SELECT 1` is identical on MySQL and MariaDB, so the probe needs no change when the datasource
provider switches to `mysql` and the driver adapter to `@prisma/adapter-mariadb` (ADR 0001, PORT-01).
