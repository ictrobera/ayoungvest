// Creates the restricted application role and its grants (PP1.2-S01, D-251). Two roles:
// the owner (MIGRATION_DATABASE_URL) runs migrations and this script; the app (DATABASE_URL, user
// `app_user`) may read and write ordinary tables but never change or delete audit rows.
// Idempotent: run it any time, before or after migrations. Local and CI only unless
// --allow-remote. On Yegara cPanel makes the app login (a cPanel user can't create roles), and
// `db:grants` (db-grants.mjs, D-692) gives it the same grants (docs/runbooks/audit-log.md).
// Usage: node scripts/db-roles.mjs [--allow-remote]   (npm run db:roles, db:roles:test)
import pg from 'pg';

import { grantApp, PROTECTED, SAFE_SEARCH_PATH } from './db-grants-pg.mjs';

try {
  process.loadEnvFile('.env');
} catch {
  // CI provides the variables directly.
}

const APP_ROLE = 'app_user';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'postgres']);

const fail = (message) => {
  console.error(`db:roles: ${message}`);
  process.exit(1);
};

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
const appUrl = process.env.DATABASE_URL;
if (!ownerUrl || !appUrl) fail('MIGRATION_DATABASE_URL and DATABASE_URL must both be set.');
const owner = new URL(ownerUrl);
const app = new URL(appUrl);
const roleOf = (url) => decodeURIComponent(url.username);
const appUser = roleOf(app);
if (roleOf(owner) === appUser) {
  fail(`DATABASE_URL uses the owner role; it must use ${APP_ROLE} (see .env.example).`);
}
if (appUser !== APP_ROLE) fail(`DATABASE_URL must use the role ${APP_ROLE}, not "${appUser}".`);
if (owner.hostname !== app.hostname || owner.pathname !== app.pathname) {
  fail('MIGRATION_DATABASE_URL and DATABASE_URL must point at the same database.');
}
if (!LOCAL_HOSTS.has(owner.hostname) && !process.argv.includes('--allow-remote')) {
  fail(`${owner.hostname} is not a local database; pass --allow-remote to set up a hosted one.`);
}

const client = new pg.Client({ connectionString: ownerUrl });
await client.connect();
try {
  await client.query(SAFE_SEARCH_PATH);
  const role = client.escapeIdentifier(APP_ROLE);
  const database = client.escapeIdentifier(decodeURIComponent(app.pathname.slice(1)));
  const password = client.escapeLiteral(decodeURIComponent(app.password));
  const exists = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [APP_ROLE]);
  // Roles belong to the server, so the test and dev databases share one; keep its password current.
  await client.query(
    exists.rowCount === 0
      ? `CREATE ROLE ${role} LOGIN PASSWORD ${password}`
      : `ALTER ROLE ${role} LOGIN PASSWORD ${password}`,
  );
  // The grants (db-grants-pg.mjs, shared with db:grants on Yegara and the restore).
  const statements = await grantApp(client, {
    appRole: APP_ROLE,
    ownerRole: roleOf(owner),
    database: decodeURIComponent(app.pathname.slice(1)),
  });
  const protectedTables = PROTECTED.filter((p) =>
    statements.some((s) => s.includes(`ON public."${p.table}"`)),
  ).length;
  console.log(
    `db:roles: ${APP_ROLE} ready on ${database} (${exists.rowCount === 0 ? 'created' : 'updated'}; ` +
      `${protectedTables} protected table(s)).`,
  );
} finally {
  await client.end();
}
