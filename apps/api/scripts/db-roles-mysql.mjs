// The MySQL form of db:roles (PP1.14-Y2, D-651), called by db-roles.mjs for mysql:// URLs.
// As on Yegara, where cPanel grants privileges per database: the app user may read and write
// every table of the database (no DROP, so no TRUNCATE), and the audit triggers (created here
// locally and in CI, by the release on Yegara, D-669) refuse changes to audit rows for everyone.
// Idempotent; local and CI only.
import * as mariadb from 'mariadb';

import { ensureAuditTriggers } from './db-audit-triggers.mjs';

/** Creates or updates the app user and its grants, connected as the owner. */
export async function setUpMysql(owner, app, appRole) {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(owner.hostname);
  const conn = await mariadb.createConnection({
    host: owner.hostname.replace(/^\[|\]$/g, ''),
    port: owner.port ? Number(owner.port) : 3306,
    user: decodeURIComponent(owner.username),
    password: decodeURIComponent(owner.password),
    database: decodeURIComponent(owner.pathname.slice(1)),
    allowPublicKeyRetrieval: local,
  });
  try {
    const database = decodeURIComponent(app.pathname.slice(1));
    const password = decodeURIComponent(app.password);
    // Users belong to the server, so the test and dev databases share one; keep its password current.
    await conn.query("CREATE USER IF NOT EXISTS ?@'%' IDENTIFIED BY ?", [appRole, password]);
    await conn.query("ALTER USER ?@'%' IDENTIFIED BY ?", [appRole, password]);
    await conn.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ${conn.escapeId(database)}.* TO ?@'%'`,
      [appRole],
    );
    await ensureAuditTriggers(conn);
    const triggers = await conn.query(
      `SELECT COUNT(*) AS n FROM information_schema.triggers
        WHERE trigger_schema = ? AND event_object_table IN ('audit_events', 'audit_chain_head')`,
      [database],
    );
    console.log(
      `db:roles: ${appRole} ready on ${database} (${Number(triggers[0].n)} audit trigger(s)).`,
    );
  } finally {
    await conn.end();
  }
}
