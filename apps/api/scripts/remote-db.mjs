// Tasks on the hosted database from this PC (D-386, D-387): the founder runs this in their own
// terminal. It asks for the owner connection string (Supabase "Session pooler", port 5432, with
// [YOUR-PASSWORD] left in) and the database password, both without showing them; the password is
// percent-encoded here. Both stay in this process's memory only and go to one task:
//
//   node scripts/remote-db.mjs url       the finished owner URL to the clipboard (for the GitHub
//                                         secret BACKUP_DATABASE_URL and Render's
//                                         MIGRATION_DATABASE_URL)
//
//   node scripts/remote-db.mjs migrate   our Prisma migrations (prisma migrate deploy), first on a
//                                         new database, so the tables exist before app_user
//   node scripts/remote-db.mjs roles     create or update app_user with a new random password;
//                                         the finished app_user URL (transaction pooler, 6543) is
//                                         copied to the clipboard, never printed
//   node scripts/remote-db.mjs seed      reference data (legal documents), npm run db:seed
//   node scripts/remote-db.mjs account   a verified account, asking for email, name and password
//                                         (add --admin for an admin); never an e2e test account
//   node scripts/remote-db.mjs smoke     a read-only check of the app connection through the
//                                         transaction pooler (asks for the app_user URL)
//   node scripts/remote-db.mjs export    an encrypted pg_dump of another database (the Render one),
//                                         to Documentsayoungvest-backups
//   node scripts/remote-db.mjs decrypt <file>   opens such an export again
//
// Nothing here prints, logs or writes a password or connection string.
import { spawnSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline';

import { withPassword } from './db-url.mjs';

const task = process.argv[2];
const rest = process.argv.slice(3);
const TASKS = ['url', 'migrate', 'roles', 'seed', 'account', 'smoke', 'export', 'decrypt'];
if (!TASKS.includes(task)) {
  console.error(`usage: node scripts/remote-db.mjs <${TASKS.join('|')}> [--admin]`);
  process.exit(2);
}

/** Reads a line without echoing it (the terminal shows nothing while typing or pasting). */
function secret(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: stdin, output: stdout, terminal: true });
    rl._writeToOutput = (text) => {
      if (text.startsWith(question)) stdout.write(question);
    };
    rl.question(question, (answer) => {
      rl.close();
      stdout.write('\n');
      resolve(answer.trim());
    });
  });
}
function ask(question) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: stdin, output: stdout });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}
const fail = (message) => {
  console.error(`remote-db: ${message}`);
  process.exit(1);
};
function parse(url, what) {
  try {
    const parsed = new URL(url);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) throw new Error();
    return parsed;
  } catch {
    return fail(`that doesn't look like a postgresql:// URL (${what}).`);
  }
}
/** Runs a command with the given extra variables; its own output only. */
function run(command, args, env) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) fail(`${command} ${args.join(' ')} failed.`);
}
function copyToClipboard(text) {
  const command =
    process.platform === 'win32' ? 'clip' : process.platform === 'darwin' ? 'pbcopy' : 'xclip';
  const args = process.platform === 'linux' ? ['-selection', 'clipboard'] : [];
  const result = spawnSync(command, args, { input: text });
  if (result.status !== 0) fail('could not copy to the clipboard.');
}

// Encrypted files (export/decrypt): "AVX1" + salt (16) + IV (12) + tag (16) + AES-256-GCM data;
// the key comes from the passphrase through scrypt.
const MAGIC = Buffer.from('AVX1');
const keyFrom = (passphrase, salt) =>
  scryptSync(passphrase, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

if (task === 'export') {
  // A one-off safekeeping copy of another database (the Render one, D-386): pg_dump in Docker
  // (PostgreSQL 17.11), encrypted here, written to the backups folder. The URL goes to Docker
  // as an environment variable, never on the command line.
  const sourceUrl = await secret('Database to export (Render "External Database URL"): ');
  parse(sourceUrl, 'export');
  const passphrase = await secret('Encryption passphrase (from your password manager): ');
  if (passphrase.length < 16) fail('use a passphrase of at least 16 characters.');
  const dump = spawnSync(
    'docker',
    [
      'run',
      '--rm',
      '-e',
      'PGURL',
      'postgres:17.11',
      'sh',
      '-c',
      'pg_dump --dbname="$PGURL" --format=custom --compress=9 --no-owner',
    ],
    { env: { ...process.env, PGURL: sourceUrl }, maxBuffer: 1024 * 1024 * 1024 },
  );
  if (dump.status !== 0) fail(`pg_dump failed: ${String(dump.stderr).split('\n')[0]}`);
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFrom(passphrase, salt), iv);
  const data = Buffer.concat([cipher.update(dump.stdout), cipher.final()]);
  const dir = join(homedir(), 'Documents', 'ayoungvest-backups');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `render-db-${new Date().toISOString().slice(0, 10)}.dump.avx`);
  writeFileSync(file, Buffer.concat([MAGIC, salt, iv, cipher.getAuthTag(), data]));
  console.log(`remote-db: encrypted export written: ${file} (${data.length} bytes).`);
  console.log("remote-db: now remove your IP from the Render database's Access control.");
  process.exit(0);
}

if (task === 'decrypt') {
  // Opens an export from `export` again: node scripts/remote-db.mjs decrypt <file> → <file>.dump
  const file = rest[0];
  if (!file) fail('usage: node scripts/remote-db.mjs decrypt <file.avx>');
  const raw = readFileSync(file);
  if (!raw.subarray(0, 4).equals(MAGIC)) fail('not an encrypted export from this helper.');
  const passphrase = await secret('Encryption passphrase: ');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    keyFrom(passphrase, raw.subarray(4, 20)),
    raw.subarray(20, 32),
  );
  decipher.setAuthTag(raw.subarray(32, 48));
  let plain;
  try {
    plain = Buffer.concat([decipher.update(raw.subarray(48)), decipher.final()]);
  } catch {
    fail('wrong passphrase or a damaged file.');
  }
  const out = file.replace(/\.avx$/, '');
  writeFileSync(out, plain);
  console.log(`remote-db: decrypted to ${out} (pg_restore custom format).`);
  process.exit(0);
}

if (task === 'smoke') {
  const appUrl = await secret('app_user connection string (Transaction pooler, 6543): ');
  parse(appUrl, 'app_user');
  run(
    'npx',
    ['tsx', '--conditions=development', '--env-file-if-exists=.env', 'src/scripts/db-smoke.ts'],
    {
      DATABASE_URL: appUrl,
    },
  );
  process.exit(0);
}

// The owner login: Supabase's "Session pooler" string with [YOUR-PASSWORD] left in it, then the
// password on its own, percent-encoded here (special characters can't break the URL).
const template = await secret(
  'Session pooler connection string (port 5432, with [YOUR-PASSWORD] still in it): ',
);
const ownerPassword = await secret('Database password (from your password manager): ');
let ownerUrl;
try {
  ownerUrl = withPassword(template, ownerPassword);
} catch (error) {
  fail(error.message);
}
const owner = parse(ownerUrl, 'owner');

if (task === 'url') {
  // The finished owner URL for GitHub's BACKUP_DATABASE_URL and Render's MIGRATION_DATABASE_URL.
  copyToClipboard(ownerUrl);
  console.log(
    'remote-db: the owner connection string (session pooler) is on your clipboard. Paste it ' +
      'where it belongs now; it is shown nowhere else.',
  );
  process.exit(0);
}

if (task === 'roles') {
  // The app connects through the transaction pooler (6543) as app_user.<project-ref>.
  const ref = decodeURIComponent(owner.username).split('.')[1];
  const app = new URL(ownerUrl);
  app.username = ref ? `app_user.${ref}` : 'app_user';
  app.password = randomBytes(24).toString('base64url');
  app.port = '6543';
  app.searchParams.set('sslmode', 'require');
  app.searchParams.set('pgbouncer', 'true');
  run('node', ['scripts/db-roles.mjs', '--allow-remote'], {
    MIGRATION_DATABASE_URL: ownerUrl,
    DATABASE_URL: app.toString(),
  });
  copyToClipboard(app.toString());
  console.log(
    'remote-db: the app_user connection string is on your clipboard. Paste it into Render ' +
      '(ayoungvest-api → Environment → DATABASE_URL) now; the password is shown nowhere else.',
  );
  process.exit(0);
}

const env = { DATABASE_URL: ownerUrl, MIGRATION_DATABASE_URL: ownerUrl };
if (task === 'migrate') {
  run('npx', ['--no-install', 'prisma', 'migrate', 'deploy'], env);
  process.exit(0);
}
if (task === 'seed') {
  run('npm', ['run', 'db:seed'], env);
  process.exit(0);
}

// task === 'account'
const email = await ask('Email: ');
const name = await ask('Display name: ');
const password = await secret('Password (10–128 characters): ');
const again = await secret('Password again: ');
if (password !== again) fail('the passwords are different; nothing was created.');
run(
  'npx',
  [
    'tsx',
    '--conditions=development',
    '--env-file-if-exists=.env',
    'src/scripts/create-account.ts',
    '--email',
    email,
    '--name',
    name,
    ...rest,
  ],
  { ...env, ACCOUNT_PASSWORD: password },
);
