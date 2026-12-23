// Who is using the database, without any secret (D-404): on Yegara (PP1.14-Y6, D-670), in the app
// folder, `node scripts/db-activity.mjs` (the app login from .env). Prints the open connections by
// login, how often the users table has been read, and the number of accounts and sessions, to
// check the pool sizes stay under the account's 20.
import pg from 'pg';

try {
  process.loadEnvFile('.env');
} catch {
  // The variables come from the environment.
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('db-activity: DATABASE_URL must be set.');
  process.exit(2);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const activity = await client.query(
    `SELECT usename AS login, coalesce(nullif(application_name, ''), '-') AS app,
            coalesce(state, '-') AS state, count(*)::int AS n
       FROM pg_stat_activity
      WHERE datname = current_database() AND pid <> pg_backend_pid() AND usename IS NOT NULL
      GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`,
  );
  const users = await client.query(
    `SELECT coalesce(seq_scan, 0)::bigint AS seq, coalesce(idx_scan, 0)::bigint AS idx
       FROM pg_stat_user_tables WHERE relname = 'users'`,
  );
  const counts = await client.query(
    `SELECT (SELECT count(*) FROM users)::int AS users, (SELECT count(*) FROM sessions)::int AS sessions`,
  );
  console.log(`  at ${new Date().toISOString()}`);
  console.log('  connections to this database (other than this check):');
  if (activity.rows.length === 0) console.log('    none');
  for (const row of activity.rows) {
    console.log(
      `    ${row.login.padEnd(12)} ${row.app.padEnd(24)} ${row.state.padEnd(20)} ${row.n}`,
    );
  }
  const u = users.rows[0] ?? { seq: 0, idx: 0 };
  console.log(
    `  users table read: ${u.seq} full scans, ${u.idx} index lookups (since stats reset)`,
  );
  console.log(`  accounts: ${counts.rows[0].users}; sessions: ${counts.rows[0].sessions}`);
} finally {
  await client.end();
}
