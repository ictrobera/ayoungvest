// Tasks on the hosted database from this PC (D-386, D-387): the founder runs this in their own
// terminal. It asks for the owner connection string (Supabase "Session pooler", port 5432, with
// [YOUR-PASSWORD] left in) and the database password, both without showing them; the password is
// percent-encoded here, and the login is tested. Prompts are robust to pastes (D-389). Both stay in this process's memory only and go to one task:
//
//   node scripts/remote-db.mjs secrets   tests the login, asks for a backup passphrase (twice) and
//                                         saves the GitHub Actions secrets BACKUP_DATABASE_URL and
//                                         BACKUP_PASSPHRASE with gh; nothing printed or copied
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
import { fileURLToPath } from 'node:url';

import {
  checkConnectionString,
  checkPassphrase,
  checkPassword,
  checkPoolerTemplate,
  withPassword,
} from './db-url.mjs';
import { createLineReader } from './terminal-input.mjs';

const task = process.argv[2];
const rest = process.argv.slice(3);
const API_DIR = fileURLToPath(new URL('..', import.meta.url));
const CA_FILE = join(API_DIR, 'certs', 'supabase-ca.crt');
const REPO = 'ictrobera/ayoungvest';
const TASKS = ['secrets', 'migrate', 'roles', 'seed', 'account', 'smoke', 'export', 'decrypt'];
if (!TASKS.includes(task)) {
  console.error(`usage: node scripts/remote-db.mjs <${TASKS.join('|')}> [--admin]`);
  process.exit(2);
}

if (!stdin.isTTY) {
  console.error(
    'remote-db: run this in your own terminal window (it reads the keyboard directly).',
  );
  process.exit(2);
}

// One reader for the whole run (D-389): nothing pasted is echoed or reaches the shell while the
// helper runs, extra line breaks are ignored, and a wrong answer is asked again, not fatal.
// It is closed while another program runs (run) and opened again for the next question.
let reader = null;
function openReader() {
  if (!reader || reader.isClosed()) {
    reader = createLineReader({
      input: stdin,
      output: stdout,
      onCancel: () => {
        console.log('remote-db: cancelled.');
        process.exit(130);
      },
    });
  }
  return reader;
}
const closeReader = () => reader?.close();
let clipboardHoldsSecret = false;
process.on('exit', () => {
  closeReader();
  if (clipboardHoldsSecret) clearClipboard(); // also after Ctrl+C or an error
});

const fail = (message) => {
  closeReader();
  console.error(`remote-db: ${message}`);
  process.exit(1);
};
const STOP =
  "Stopped after three tries; nothing was saved. Don't paste anything more into this window. " +
  'Start the command again when ready.';

/**
 * Asks until the answer passes `check` (three tries). Hidden unless echo is set. A check's
 * message never repeats the answer.
 */
async function askChecked(question, { echo = false, check = () => null } = {}) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const answer = (await openReader().read(question, { echo })).trim();
    if (!echo) console.log('  (received, not shown)');
    if (openReader().droppedExtraLines()) console.log('  (the extra pasted lines were ignored)');
    const problem = check(answer);
    if (!problem) return answer;
    console.log(`  ${problem}`);
  }
  return fail(STOP);
}
const secret = (question, check) => askChecked(question, { check });
const ask = (question) => askChecked(question, { echo: true });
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
  closeReader(); // give the terminal to the other program while it runs
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    // Supabase's CA, so SSL is verified (sslmode=require means verify-full in pg).
    env: { ...process.env, NODE_EXTRA_CA_CERTS: CA_FILE, ...env },
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) fail(`${command} ${args.join(' ')} failed.`);
}
// The clipboard (D-390): on Windows, marked so clipboard history (Win+V) and cloud sync don't keep
// it; the value reaches PowerShell through an environment variable, never the command line.
const PS_SET = [
  'Add-Type -AssemblyName System.Windows.Forms',
  '$d = New-Object System.Windows.Forms.DataObject',
  '$d.SetData([System.Windows.Forms.DataFormats]::UnicodeText, $env:AV_CLIP)',
  "$d.SetData('CanIncludeInClipboardHistory', [System.IO.MemoryStream]::new([byte[]](0,0,0,0)))",
  "$d.SetData('CanUploadToCloudClipboard', [System.IO.MemoryStream]::new([byte[]](0,0,0,0)))",
  '[System.Windows.Forms.Clipboard]::SetDataObject($d, $true)',
].join('; ');
const PS_CLEAR =
  'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Clipboard]::Clear()';
function powershell(script, env = {}) {
  return spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-STA', '-Command', script],
    {
      env: { ...process.env, ...env },
      stdio: 'ignore',
    },
  ).status;
}
function copyToClipboard(text) {
  let status;
  if (process.platform === 'win32') status = powershell(PS_SET, { AV_CLIP: text });
  else {
    const command = process.platform === 'darwin' ? 'pbcopy' : 'xclip';
    const args = process.platform === 'linux' ? ['-selection', 'clipboard'] : [];
    status = spawnSync(command, args, { input: text }).status;
  }
  if (status !== 0) fail('could not copy to the clipboard.');
  clipboardHoldsSecret = true;
}
function clearClipboard() {
  if (process.platform === 'win32') powershell(PS_CLEAR);
  else {
    const command = process.platform === 'darwin' ? 'pbcopy' : 'xclip';
    const args = process.platform === 'linux' ? ['-selection', 'clipboard'] : [];
    spawnSync(command, args, { input: '' });
  }
  clipboardHoldsSecret = false;
}

/**
 * Puts one value on the clipboard and waits until the founder types "done" (D-390). A bare Enter
 * does nothing; anything else typed or pasted here is ignored and never shown. Then the
 * clipboard is cleared.
 */
async function handOver(value, what, where) {
  copyToClipboard(value);
  console.log(`\nOn your clipboard: ${what}.`);
  console.log(`Paste it into ${where}, then type done here and press Enter.`);
  for (;;) {
    const answer = (await openReader().read('> ')).trim().toLowerCase();
    if (answer === 'done') break;
    console.log('  (ignored and not shown; type done when you have pasted it)');
  }
  clearClipboard();
  console.log('  Clipboard cleared.');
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
  const sourceUrl = await secret(
    'Database to export (Render "External Database URL"): ',
    checkConnectionString,
  );
  parse(sourceUrl, 'export');
  const passphrase = await secret(
    'Encryption passphrase (from your password manager): ',
    checkPassphrase,
  );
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
  const appUrl = await secret(
    'app_user connection string (Transaction pooler, 6543): ',
    checkConnectionString,
  );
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
console.log(
  'Paste with Ctrl+V or a right-click. Nothing you paste is shown; extra line breaks are fine.',
);
const template = await secret(
  'Step 1 of 2. Session pooler connection string (port 5432, [YOUR-PASSWORD] still in it): ',
  checkPoolerTemplate,
);
const ownerPassword = await secret(
  'Step 2 of 2. Database password (from your password manager): ',
  checkPassword,
);
let ownerUrl;
try {
  ownerUrl = withPassword(template, ownerPassword);
} catch (error) {
  fail(error.message);
}
const owner = parse(ownerUrl, 'owner');
checkOwnerLogin(ownerUrl, ownerPassword);

/**
 * Logs in once (SSL verified with Supabase's CA, apps/api/certs) and checks the role is the owner,
 * so a wrong or old password is caught before anything is saved. Prints no secret.
 */
function checkOwnerLogin(url, password) {
  console.log('Checking the login with Supabase…');
  const probe =
    "const { Client } = require('pg');" +
    'const c = new Client({ connectionString: process.env.CHECK_URL });' +
    "c.connect().then(() => c.query('select current_user as u'))" +
    ".then((r) => { console.log('OK ' + r.rows[0].u); return c.end(); })" +
    ".catch((e) => { console.log('ERR ' + (e.code || '') + ' ' + String(e.message).split('\\n')[0]); process.exit(1); });";
  const result = spawnSync(process.execPath, ['-e', probe], {
    cwd: API_DIR,
    encoding: 'utf8',
    timeout: 30_000,
    env: {
      ...process.env,
      CHECK_URL: url,
      NODE_EXTRA_CA_CERTS: CA_FILE,
    },
  });
  const out = String(result.stdout || '')
    .split(password)
    .join('***')
    .split(encodeURIComponent(password))
    .join('***')
    .trim();
  if (out === 'OK postgres') {
    console.log('  The login works.');
    return;
  }
  if (out.startsWith('OK ')) fail('that login is not the owner (postgres); nothing was saved.');
  const hint = /28P01|password|authentication/i.test(out)
    ? ' The password was not accepted: use the new one (after a reset, wait a minute and try again).'
    : /certificate|CERT|self.signed/i.test(out)
      ? ' The SSL certificate check failed; tell Claude this message.'
      : '';
  fail(`the login failed; nothing was saved. ${out.replace(/^ERR\s*/, '') || 'No answer.'}${hint}`);
}

if (task === 'secrets') {
  // GitHub Actions secrets for the nightly backup (D-389): BACKUP_DATABASE_URL (this owner URL)
  // and BACKUP_PASSPHRASE. Values go to `gh secret set` through stdin, never as arguments.
  const passphrase = await secret(
    'Backup passphrase (generate a long one in your password manager first): ',
    (value) =>
      checkPassphrase(value) ??
      (value === ownerPassword ? 'Use a different passphrase from the database password.' : null),
  );
  const again = await secret('The same backup passphrase again: ');
  if (again !== passphrase) fail('the two passphrases are different; nothing was saved.');
  closeReader();
  const gh = (args, input) =>
    spawnSync('gh', args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  if (gh(['auth', 'status']).status !== 0) {
    fail('GitHub CLI is not signed in (gh auth login); nothing was saved.');
  }
  for (const [name, value] of [
    ['BACKUP_DATABASE_URL', ownerUrl],
    ['BACKUP_PASSPHRASE', passphrase],
  ]) {
    const set = gh(['secret', 'set', name, '--repo', REPO, '--app', 'actions'], value);
    if (set.status !== 0) {
      fail(`could not save ${name}: ${String(set.stderr).split('\n')[0]}`);
    }
    console.log(`  Saved ${name} in GitHub (${REPO}, Actions secrets).`);
  }
  const list = gh(['secret', 'list', '--repo', REPO, '--app', 'actions']);
  const rows = String(list.stdout)
    .split('\n')
    .filter((row) => /^BACKUP_(DATABASE_URL|PASSPHRASE)\s/.test(row));
  console.log('GitHub now lists (names and dates only):');
  for (const row of rows) console.log(`  ${row.replace(/\s+/g, '  ')}`);
  console.log('Done. Keep the passphrase in your password manager. You can close this window.');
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
  // The smoke check right away, with the new login (so its URL never has to be pasted back).
  run(
    'npx',
    ['tsx', '--conditions=development', '--env-file-if-exists=.env', 'src/scripts/db-smoke.ts'],
    { DATABASE_URL: app.toString() },
  );
  // Both values for Render, one at a time (D-390). Save them in Render without deploying yet.
  await handOver(
    app.toString(),
    'the app_user connection string (transaction pooler, 6543)',
    'Render → ayoungvest-api → Environment → DATABASE_URL',
  );
  await handOver(
    ownerUrl,
    'the owner connection string (session pooler, 5432)',
    'Render → ayoungvest-api → Environment → MIGRATION_DATABASE_URL',
  );
  console.log(
    '\nDone. Both values are in Render (as you confirmed); the clipboard is empty. Running ' +
      'roles again makes a new app_user password, so Render would need the new value.',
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
const password = await secret('Password (10–128 characters): ', (v) =>
  v.length >= 10 && v.length <= 128 ? null : 'Use 10 to 128 characters.',
);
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
