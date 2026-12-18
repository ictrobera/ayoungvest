// Creates the restricted application role and its grants (PP1.2-S01, D-251). Two roles:
// the owner (MIGRATION_DATABASE_URL) runs migrations and this script; the app (DATABASE_URL, user
// `app_user`) may read and write ordinary tables but never change or delete audit rows.
// MySQL URLs are handled by db-roles-mysql.mjs (Y2). Idempotent: run it any time, before or after
// migrations. Local and CI only unless --allow-remote (hosted databases are set up by hand,
// docs/runbooks/audit-log.md).
// Usage: node scripts/db-roles.mjs [--allow-remote]   (npm run db:roles, db:roles:test)
import pg from 'pg';

try {
  process.loadEnvFile('.env');
} catch {
  // CI provides the variables directly.
}

const APP_ROLE = 'app_user';
/** Tables the app may only read and insert into (or, for the head, read and update). */
const PROTECTED = [
  { table: 'audit_events', revoke: 'UPDATE, DELETE, TRUNCATE', grant: 'SELECT, INSERT' },
  { table: 'audit_chain_head', revoke: 'INSERT, DELETE, TRUNCATE', grant: 'SELECT, UPDATE' },
];
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'postgres', 'mysql']);

const fail = (message) => {
  console.error(`db:roles: ${message}`);
  process.exit(1);
};

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
const appUrl = process.env.DATABASE_URL;
if (!ownerUrl || !appUrl) fail('MIGRATION_DATABASE_URL and DATABASE_URL must both be set.');
const owner = new URL(ownerUrl);
const app = new URL(appUrl);
// Supabase's pooler logs in as "<role>.<project-ref>" (D-386); the role is the part before the dot.
const roleOf = (url) => decodeURIComponent(url.username).split('.')[0];
const appUser = roleOf(app);
if (roleOf(owner) === appUser) {
  fail(`DATABASE_URL uses the owner role; it must use ${APP_ROLE} (see .env.example).`);
}
if (appUser !== APP_ROLE) fail(`DATABASE_URL must use the role ${APP_ROLE}, not "${appUser}".`);
// The poolers differ by port (session 5432, transaction 6543), so compare the host name only.
if (owner.hostname !== app.hostname || owner.pathname !== app.pathname) {
  fail('MIGRATION_DATABASE_URL and DATABASE_URL must point at the same database.');
}
if (!LOCAL_HOSTS.has(owner.hostname) && !process.argv.includes('--allow-remote')) {
  fail(`${owner.hostname} is not a local database; pass --allow-remote to set up a hosted one.`);
}

// MySQL (PP1.14-Y2, D-651): database-wide grants and the audit triggers, as on Yegara.
if (owner.protocol === 'mysql:') {
  const { setUpMysql } = await import('./db-roles-mysql.mjs');
  await setUpMysql(owner, app, APP_ROLE);
  process.exit(0);
}

const client = new pg.Client({ connectionString: ownerUrl });
await client.connect();
try {
  const role = client.escapeIdentifier(APP_ROLE);
  const ownerRole = client.escapeIdentifier(roleOf(owner));
  const database = client.escapeIdentifier(decodeURIComponent(app.pathname.slice(1)));
  const password = client.escapeLiteral(decodeURIComponent(app.password));
  const exists = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [APP_ROLE]);
  // Roles belong to the server, so the test and dev databases share one; keep its password current.
  await client.query(
    exists.rowCount === 0
      ? `CREATE ROLE ${role} LOGIN PASSWORD ${password}`
      : `ALTER ROLE ${role} LOGIN PASSWORD ${password}`,
  );
  await client.query(`GRANT CONNECT ON DATABASE ${database} TO ${role}`);
  await client.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
  await client.query(
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`,
  );
  await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
  // Tables created by later migrations (run as the owner) get the same grants automatically.
  await client.query(
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${ownerRole} IN SCHEMA public ` +
      `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${role}`,
  );
  await client.query(
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${ownerRole} IN SCHEMA public ` +
      `GRANT USAGE, SELECT ON SEQUENCES TO ${role}`,
  );
  const tables = await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [['_prisma_migrations', ...PROTECTED.map((p) => p.table)]],
  );
  const present = new Set(tables.rows.map((r) => r.table_name));
  // Supabase (D-386): its Data API roles (anon, authenticated and the service key's service_role) get nothing in our schema, now or later, even
  // though the Data API is turned off (a second lock). Skipped where the roles don't exist.
  const apiRoles = await client.query(
    "SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role') ORDER BY rolname",
  );
  if (apiRoles.rowCount > 0) {
    const names = apiRoles.rows.map((r) => client.escapeIdentifier(r.rolname)).join(', ');
    await client.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${names}`);
    await client.query(`REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${names}`);
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE ${ownerRole} IN SCHEMA public REVOKE ALL ON TABLES FROM ${names}`,
    );
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE ${ownerRole} IN SCHEMA public REVOKE ALL ON SEQUENCES FROM ${names}`,
    );
    await client.query(`REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM ${names}`);
    await client.query(
      `ALTER DEFAULT PRIVILEGES FOR ROLE ${ownerRole} IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM ${names}`,
    );
    // Not even the right to look into the schema.
    await client.query(`REVOKE ALL ON SCHEMA public FROM ${names}`);
  }
  // The app never needs the migration history.
  if (present.has('_prisma_migrations')) {
    await client.query(`REVOKE ALL ON "_prisma_migrations" FROM ${role}`);
  }
  for (const { table, revoke, grant } of PROTECTED) {
    if (!present.has(table)) continue;
    const name = client.escapeIdentifier(table);
    await client.query(`REVOKE ${revoke} ON ${name} FROM ${role}`);
    await client.query(`GRANT ${grant} ON ${name} TO ${role}`);
  }
  console.log(
    `db:roles: ${APP_ROLE} ready on ${database} (${exists.rowCount === 0 ? 'created' : 'updated'}; ` +
      `${PROTECTED.filter((p) => present.has(p.table)).length} protected table(s)).`,
  );
} finally {
  await client.end();
}
