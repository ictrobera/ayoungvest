// The MySQL audit triggers (PP1.14-Y2, D-651; Y6, D-669): audit rows are never changed or deleted,
// and the chain head keeps its one row, for every login. They were in the baseline migration; an
// owner without SUPER can create triggers only when the binary log is off or
// log_bin_trust_function_creators is on, which Yegara's answer (production-services.md §4b) may
// not allow, and a failing migration would stop every release. So they are created here, after
// the migrations, when MYSQL_AUDIT_TRIGGERS is `on` (the default); with `off` the audit log's hash
// chain check is the guard. Idempotent: only missing triggers are created.
//   node scripts/db-audit-triggers.mjs    (MIGRATION_DATABASE_URL, the owner; from the app folder)
import { pathToFileURL } from 'node:url';

import * as mariadb from 'mariadb';

export const AUDIT_TRIGGERS = [
  ['audit_events_no_update', 'BEFORE UPDATE ON `audit_events`', 'audit_events is append-only'],
  ['audit_events_no_delete', 'BEFORE DELETE ON `audit_events`', 'audit_events is append-only'],
  [
    'audit_chain_head_no_insert',
    'BEFORE INSERT ON `audit_chain_head`',
    'audit_chain_head has one row',
  ],
  [
    'audit_chain_head_no_delete',
    'BEFORE DELETE ON `audit_chain_head`',
    'audit_chain_head has one row',
  ],
];

/** Creates the missing triggers on the connection's database; returns how many it created. */
export async function ensureAuditTriggers(conn) {
  const rows = await conn.query(
    'SELECT trigger_name AS name FROM information_schema.triggers WHERE trigger_schema = DATABASE()',
  );
  const present = new Set(rows.map((row) => row.name));
  let created = 0;
  for (const [name, timing, message] of AUDIT_TRIGGERS) {
    if (present.has(name)) continue;
    await conn.query(
      `CREATE TRIGGER \`${name}\` ${timing} FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '${message}'`,
    );
    created += 1;
  }
  return created;
}

/** A connection from a mysql:// URL (the owner). */
export function connect(url) {
  const u = new URL(url);
  return mariadb.createConnection({
    host: u.hostname.replace(/^\[|\]$/g, ''),
    port: u.port ? Number(u.port) : 3306,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.slice(1)),
    allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname),
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.loadEnvFile('.env');
  } catch {
    // The variables come from the environment.
  }
  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL || '';
  if (!url.startsWith('mysql:')) {
    console.log('db-audit-triggers: not a MySQL database; nothing to do.');
    process.exit(0);
  }
  if ((process.env.MYSQL_AUDIT_TRIGGERS ?? 'on') === 'off') {
    console.log(
      'db-audit-triggers: off (MYSQL_AUDIT_TRIGGERS); the hash chain check guards the audit log.',
    );
    process.exit(0);
  }
  const conn = await connect(url);
  try {
    const created = await ensureAuditTriggers(conn);
    console.log(
      `db-audit-triggers: ${AUDIT_TRIGGERS.length} audit triggers in place (${created} created).`,
    );
  } catch (error) {
    // 1419: the binary log is on and log_bin_trust_function_creators off (D-651).
    const refused = error?.errno === 1419 || error?.errno === 1227;
    console.error(
      refused
        ? 'db-audit-triggers: MySQL refused the triggers (binary log on, no SUPER). Set ' +
            'MYSQL_AUDIT_TRIGGERS=off in .env (D-669) and run the release again.'
        : `db-audit-triggers: failed (${error?.code ?? 'error'}).`,
    );
    process.exitCode = 1;
  } finally {
    await conn.end();
  }
}
