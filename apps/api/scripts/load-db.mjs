// Creates or drops the local load-test database (PP1.14-S08, D-601). `create` makes the database,
// applies the migrations, sets up the app role and the reference data; `drop` removes it all.
// The test and development databases are never touched.
// Usage: node scripts/load-db.mjs create|drop
import { spawnSync } from 'node:child_process';

import pg from 'pg';

import { LOAD_DATABASE, toLoadUrl } from './with-load-db.mjs';

try {
  process.loadEnvFile('.env');
} catch {
  // The variables come from the environment.
}

const ownerUrl = toLoadUrl(
  process.env.MIGRATION_DATABASE_URL_TEST || process.env.DATABASE_URL_TEST,
);
if (!ownerUrl) {
  console.error('load-db: MIGRATION_DATABASE_URL_TEST must be a local postgres URL.');
  process.exit(1);
}
const admin = new URL(ownerUrl);
admin.pathname = '/postgres';
const owner = decodeURIComponent(new URL(ownerUrl).username);

const run = (command) => {
  const result = spawnSync(`node scripts/with-load-db.mjs ${command}`, {
    stdio: 'inherit',
    shell: true,
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

const action = process.argv[2];
const client = new pg.Client({ connectionString: admin.toString() });
await client.connect();
try {
  const exists = (
    await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [LOAD_DATABASE])
  ).rowCount;
  if (action === 'drop') {
    if (exists) await client.query(`DROP DATABASE ${LOAD_DATABASE} WITH (FORCE)`);
    console.log(`load-db: ${LOAD_DATABASE} dropped.`);
  } else if (action === 'create') {
    if (!exists) await client.query(`CREATE DATABASE ${LOAD_DATABASE} OWNER "${owner}"`);
    console.log(`load-db: ${LOAD_DATABASE} ready; migrating.`);
  } else {
    console.error('Usage: node scripts/load-db.mjs create|drop');
    process.exit(2);
  }
} finally {
  await client.end();
}
if (action === 'create') {
  run('node scripts/db-roles.mjs');
  run('npx prisma migrate deploy');
  run('node scripts/db-roles.mjs'); // again, now that the protected tables exist
  run('npm run db:seed');
}
