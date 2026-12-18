// Who is using the hosted database, without any secret (D-404): run only through
// `node scripts/remote-db.mjs db-check`, which passes the owner URL in DATABASE_URL. Prints the
// open connections by login, how often the users table has been read, and the number of
// accounts and sessions. If the live API reads this database, app_user connections show up and
// the users counters rise when the API is used.
// On Yegara (PP1.14-Y6, D-670), in the app folder: `npm run db:activity` (the app login from
// .env): this login's connections (MySQL shows a login only its own without PROCESS) against the
// server's limits, to check the pool sizes stay under the account's 20.
import pg from 'pg';

try {
  process.loadEnvFile('.env');
} catch {
  // remote-db.mjs passes DATABASE_URL directly.
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('db-activity: DATABASE_URL must be set (use remote-db.mjs db-check).');
  process.exit(2);
}
if (url.startsWith('mysql:')) {
  const { connect } = await import('./db-audit-triggers.mjs');
  const conn = await connect(url);
  try {
    const rows = await conn.query(
      `SELECT command, coalesce(nullif(state, ''), '-') AS state, count(*) AS n
         FROM information_schema.processlist WHERE id <> CONNECTION_ID()
        GROUP BY 1, 2 ORDER BY 1, 2`,
    );
    const [limits] = await conn.query(
      'SELECT @@max_user_connections AS perLogin, @@max_connections AS server',
    );
    const [counts] = await conn.query(
      'SELECT (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM sessions) AS sessions',
    );
    const total = rows.reduce((sum, row) => sum + Number(row.n), 0);
    console.log(`  at ${new Date().toISOString()}`);
    console.log(`  this login's other connections: ${total}`);
    for (const row of rows)
      console.log(`    ${row.command.padEnd(12)} ${row.state.padEnd(24)} ${row.n}`);
    console.log(
      `  limits: ${Number(limits.perLogin) || 'none'} per login, ${limits.server} on the server`,
    );
    console.log(`  accounts: ${counts.users}; sessions: ${counts.sessions}`);
  } finally {
    await conn.end();
  }
  process.exit(0);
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
