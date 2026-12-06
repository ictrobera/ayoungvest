// Tasks on the hosted database from this PC (D-386, D-387): the founder runs this in their own
// terminal, from apps/api. The Supabase address and logins are fixed in db-url.mjs (not secrets);
// each task shows the host, user and database it will use, asks to confirm, then asks for one
// thing only: the password, without showing it (D-399). The password is percent-encoded here and
// the login is tested once. Prompts are robust to pastes (D-389). It stays in this process's
// memory only and goes to one task:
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
//   node scripts/remote-db.mjs owner-url  only the owner URL for Render's MIGRATION_DATABASE_URL,
//                                         on the clipboard again (app_user is not touched)
//   node scripts/remote-db.mjs seed      reference data (legal documents), npm run db:seed
//   node scripts/remote-db.mjs account   a verified account, asking for email, name and password
//                                         (add --admin for an admin); never an e2e test account
//   node scripts/remote-db.mjs smoke     a read-only check of the app connection through the
//                                         transaction pooler (asks for the app_user password)
//   node scripts/remote-db.mjs export    an encrypted pg_dump of another database (the Render one),
//                                         to Documentsayoungvest-backups
//   node scripts/remote-db.mjs decrypt <file>   opens such an export again
//   node scripts/remote-db.mjs backup    the daily encrypted Supabase backup while Actions is
//                                         unavailable (D-519), to Documents/ayoungvest-backups/supabase
//   node scripts/remote-db.mjs restore <file.dump.gpg> --ref <ref>   a backup into a new, empty
//                                         project (R3, D-615; docs/runbooks/restore.md), timed
//
// --ref <project ref> (and --host <pooler host> in another region) points any task at another
// project: a restore target. roles --drill stops after the smoke check (nothing for Render).
//
// Nothing here prints, logs or writes a password or connection string.
import { spawn, spawnSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';

import {
  checkConnectionString,
  checkPassphrase,
  checkPassword,
  describeLogin,
  loginsFor,
  poolerUrl,
  SSL,
  SUPABASE,
} from './db-url.mjs';
import { cleanStream, dumpTime } from './restore-sql.mjs';
import { createLineReader } from './terminal-input.mjs';

const task = process.argv[2];
const args = process.argv.slice(3);
/** The value after --name, if given. */
const option = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
// Arguments other than --ref/--host and their values (passed on to the task).
const rest = args.filter(
  (arg, i) => !['--ref', '--host'].includes(arg) && !['--ref', '--host'].includes(args[i - 1]),
);
const API_DIR = fileURLToPath(new URL('..', import.meta.url));
const CA_FILE = join(API_DIR, 'certs', 'supabase-ca.crt');
const REPO = 'ictrobera/ayoungvest';
const TASKS = [
  'secrets',
  'migrate',
  'roles',
  'owner-url',
  'seed',
  'account',
  'smoke',
  'export',
  'decrypt',
  'signin',
  'db-check',
  'account-check',
  'account-password',
  'backup',
  'restore',
];
if (!TASKS.includes(task)) {
  console.error(
    `usage: node scripts/remote-db.mjs <${TASKS.join('|')}> [--admin] [--ref <ref>] [--host <host>]`,
  );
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
// Our project, or the one named by --ref (a restore target, R3).
let OWNER_LOGIN, APP_LOGIN;
try {
  ({ owner: OWNER_LOGIN, app: APP_LOGIN } = loginsFor(option('--ref'), option('--host')));
} catch (error) {
  fail(error.message);
}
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
/** Shows where the helper will connect and goes on only after "yes" (D-399). */
async function confirmLogin(login) {
  console.log('This will connect to Supabase with:');
  for (const line of describeLogin(login)) console.log(line);
  const answer = (
    await openReader().read('Is this right? Type yes and press Enter: ', { echo: true })
  )
    .trim()
    .toLowerCase();
  if (answer !== 'yes') fail('stopped; nothing was sent to Supabase.');
}
/** The password for a login, then the finished URL (nothing shown). */
async function passwordUrl(login, question, sslmode) {
  await confirmLogin(login);
  console.log('Paste with Ctrl+V or a right-click. Nothing you paste is shown.');
  const password = await secret(question, checkPassword);
  try {
    return { password, url: poolerUrl(login, password, sslmode) };
  } catch (error) {
    return fail(error.message);
  }
}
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
    // Supabase's CA, so pg verifies the certificate (sslmode=verify-full, D-400).
    env: { ...process.env, NODE_EXTRA_CA_CERTS: CA_FILE, ...env },
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) fail(`${command} ${args.join(' ')} failed.`);
}
/** gpg: on the PATH, or the one that comes with Git for Windows (usr/bin next to git-core). */
function findGpg() {
  if (spawnSync('gpg', ['--version']).status === 0) return 'gpg';
  const exec = spawnSync('git', ['--exec-path'], { encoding: 'utf8' }).stdout?.trim();
  const gitGpg = exec && join(exec, '..', '..', '..', 'usr', 'bin', 'gpg.exe');
  if (gitGpg && spawnSync(gitGpg, ['--version']).status === 0) return gitGpg;
  return fail('gpg was not found (it comes with Git for Windows).');
}
/** Like run, but reports success instead of stopping the helper. */
function tryRun(command, args, env) {
  closeReader();
  return (
    spawnSync(command, args, {
      stdio: 'inherit',
      env: { ...process.env, NODE_EXTRA_CA_CERTS: CA_FILE, ...env },
      shell: process.platform === 'win32',
    }).status === 0
  );
}
const SMOKE_WAIT_SEC = 60;
const SMOKE_TRIES = 5;
/**
 * The smoke check with a new app_user password (D-407). Supabase's pooler may keep the old
 * password for a while after ALTER ROLE, so a failed check is tried again every minute, five
 * times, and then as often as the founder asks: the new password stays in this process (it is
 * never shown, saved or changed again), so roles need not run twice.
 */
async function smokeUntilAccepted(appUrl) {
  const smoke = () =>
    tryRun(
      'npx',
      ['tsx', '--conditions=development', '--env-file-if-exists=.env', 'src/scripts/db-smoke.ts'],
      { DATABASE_URL: appUrl },
    );
  for (;;) {
    for (let attempt = 1; attempt <= SMOKE_TRIES; attempt += 1) {
      if (smoke()) return;
      if (attempt < SMOKE_TRIES) {
        console.log(
          `  The pooler hasn't accepted the new app_user password yet. Trying again in ` +
            `${SMOKE_WAIT_SEC} s (${attempt + 1} of ${SMOKE_TRIES}); nothing was changed.`,
        );
        await new Promise((resolve) => setTimeout(resolve, SMOKE_WAIT_SEC * 1000));
      }
    }
    console.log(
      `\nStill refused after ${SMOKE_TRIES} tries. Nothing went to Render. Type wait and press ` +
        `Enter to try ${SMOKE_TRIES} more times with the same password, or quit to stop ` +
        '(stopping means the next roles run makes another password).',
    );
    for (;;) {
      const answer = (await openReader().read('> ')).trim().toLowerCase();
      if (answer === 'wait') break;
      if (answer === 'quit') fail('stopped before the smoke check passed; nothing went to Render.');
      console.log('  (type wait or quit)');
    }
  }
}
// The clipboard (D-390): on Windows, marked so clipboard history (Win+V) and cloud sync don't keep
// it; the value reaches PowerShell through an environment variable, never the command line.
const PS_SET = [
  'Add-Type -AssemblyName System.Windows.Forms',
  '$d = New-Object System.Windows.Forms.DataObject',
  '$d.SetData([System.Windows.Forms.DataFormats]::UnicodeText, $env:AV_CLIP)',
  "$d.SetData('CanIncludeInClipboardHistory', [System.IO.MemoryStream]::new([byte[]](0,0,0,0)))",
  "$d.SetData('CanUploadToCloudClipboard', [System.IO.MemoryStream]::new([byte[]](0,0,0,0)))",
  // Retries while another program (a browser, a clipboard tool) holds the clipboard.
  '[System.Windows.Forms.Clipboard]::SetDataObject($d, $true, 20, 100)',
].join('; ');
// Only the length of what is on the clipboard, to check the copy without reading it back here.
const PS_LENGTH =
  'Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Clipboard]::GetText().Length';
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
/** The clipboard's text length (Windows), or -1 when it can't be read. */
function clipboardLength() {
  const result = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-STA', '-Command', PS_LENGTH],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  const length = Number(String(result.stdout).trim());
  return result.status === 0 && Number.isInteger(length) ? length : -1;
}
function copyToClipboard(text) {
  let status;
  if (process.platform === 'win32') {
    // Copied, then checked by length (never read back); up to three tries.
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      status = powershell(PS_SET, { AV_CLIP: text });
      if (status === 0 && clipboardLength() === text.length) break;
      status = 1;
    }
  } else {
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
  console.log('If the paste comes out empty, type again and press Enter to copy it once more.');
  for (;;) {
    const answer = (await openReader().read('> ')).trim().toLowerCase();
    if (answer === 'done') break;
    if (answer === 'again') {
      copyToClipboard(value);
      console.log('  Copied again; paste it now.');
      continue;
    }
    console.log('  (ignored and not shown; type done when you have pasted it, or again)');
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

if (task === 'backup') {
  // The daily backup from this PC while GitHub Actions is unavailable (D-519): the same dump and
  // encryption as the nightly workflow (pg_dump 17.11 custom format, public schema, no owners or
  // grants; gpg AES-256 with the BACKUP_PASSPHRASE), so the restore runbook applies unchanged.
  // Everything goes through pipes: no unencrypted copy is written to disk. Checked afterwards by
  // decrypting it again and listing its tables with pg_restore. Backups older than 30 days in the
  // folder are deleted.
  const gpg = findGpg();
  const { url } = await passwordUrl(OWNER_LOGIN, 'Owner (postgres) password: ', SSL.libpq);
  const passphrase = await secret(
    'Backup passphrase (the BACKUP_PASSPHRASE from your password manager): ',
    checkPassphrase,
  );
  const again = await secret('The same passphrase again: ');
  if (again !== passphrase) fail("the two passphrases don't match; nothing was made.");
  closeReader();
  console.log('remote-db: dumping the database (this takes a minute)...');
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
      'pg_dump --dbname="$PGURL" --format=custom --compress=9 --no-owner --no-privileges --schema=public',
    ],
    { env: { ...process.env, PGURL: url }, maxBuffer: 1024 * 1024 * 1024 },
  );
  if (dump.status !== 0) fail(`pg_dump failed: ${String(dump.stderr).split('\n')[0]}`);
  if (dump.stdout.length < 1024)
    fail(`the dump is suspiciously small (${dump.stdout.length} bytes).`);
  const gpgRun = (args, input) =>
    spawnSync(
      gpg,
      ['--batch', '--yes', '--pinentry-mode', 'loopback', '--passphrase-fd', '0', ...args],
      {
        input: Buffer.concat([Buffer.from(`${passphrase}\n`), input]),
        maxBuffer: 1024 * 1024 * 1024,
      },
    );
  const enc = gpgRun(['--symmetric', '--cipher-algo', 'AES256'], dump.stdout);
  if (enc.status !== 0 || !enc.stdout.length) fail('gpg could not encrypt the dump.');
  // The check: decrypt what was made and list it.
  const dec = gpgRun(['--decrypt', '--quiet'], enc.stdout);
  if (dec.status !== 0 || !dec.stdout.subarray(0, 5).equals(Buffer.from('PGDMP'))) {
    fail('the encrypted backup did not decrypt again; nothing was saved.');
  }
  const list = spawnSync(
    'docker',
    ['run', '--rm', '-i', 'postgres:17.11', 'pg_restore', '--list'],
    {
      input: dec.stdout,
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  const tables = String(list.stdout)
    .split('\n')
    .filter((l) => / TABLE DATA public /.test(l)).length;
  if (list.status !== 0 || tables === 0)
    fail('pg_restore could not read the backup; nothing was saved.');
  const dir = join(homedir(), 'Documents', 'ayoungvest-backups', 'supabase');
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 16).replace(':', '');
  const file = join(dir, `ayoungvest-${stamp}Z.dump.gpg`);
  writeFileSync(file, enc.stdout);
  const cutoff = Date.now() - 30 * 86_400_000;
  const removed = readdirSync(dir).filter(
    (name) => /^ayoungvest-.*\.dump\.gpg$/.test(name) && statSync(join(dir, name)).mtimeMs < cutoff,
  );
  for (const name of removed) unlinkSync(join(dir, name));
  console.log(`remote-db: backup written: ${file}`);
  console.log(
    `remote-db: ${enc.stdout.length} bytes encrypted; decrypted again and read by pg_restore ` +
      `(${tables} tables with data).${removed.length ? ` Removed ${removed.length} older than 30 days.` : ''}`,
  );
  process.exit(0);
}

if (task === 'restore') {
  // R3 (D-615): a backup into a new, empty project, timed: the restore drill's scratch project, or
  // the replacement after the database is lost (docs/runbooks/restore.md). Decrypted in memory, the
  // SQL cleaned as in the nightly check (restore-sql.mjs), then the tables and migrations counted.
  // Never into our current project, and never into one that already has tables.
  const file = rest.find((arg) => /\.dump\.gpg$/.test(arg));
  if (!file) fail('usage: node scripts/remote-db.mjs restore <ayoungvest-….dump.gpg> --ref <ref>');
  if (!option('--ref') || option('--ref') === SUPABASE.ref) {
    fail("restore needs --ref with the new project's ref; it never writes into the current one.");
  }
  if (!existsSync(file)) fail(`no such file: ${file}`);
  const gpg = findGpg();
  const { url } = await passwordUrl(
    OWNER_LOGIN,
    "The new project's database password: ",
    SSL.libpq,
  );
  const passphrase = await secret(
    'Backup passphrase (the BACKUP_PASSPHRASE from your password manager): ',
  );
  closeReader();
  const started = Date.now();
  const minutes = () => `${((Date.now() - started) / 60_000).toFixed(1)} min`;
  const dec = spawnSync(
    gpg,
    [
      '--batch',
      '--yes',
      '--pinentry-mode',
      'loopback',
      '--passphrase-fd',
      '0',
      '--decrypt',
      '--quiet',
      file,
    ],
    { input: `${passphrase}\n`, maxBuffer: 1024 * 1024 * 1024 },
  );
  if (dec.status !== 0 || !dec.stdout.subarray(0, 5).equals(Buffer.from('PGDMP'))) {
    fail('the backup did not decrypt (wrong passphrase or a damaged file); nothing was restored.');
  }
  // psql in Docker (PostgreSQL 17.11, as the backup); the URL goes in as a variable only. Only an
  // ERROR line is shown, never the rest of psql's output (it can quote rows).
  const psqlArgs = (extra) => [
    'run',
    '--rm',
    '-i',
    '-e',
    'PGURL',
    'postgres:17.11',
    'sh',
    '-c',
    `psql "$PGURL" -v ON_ERROR_STOP=1 -q ${extra}`,
  ];
  const psqlEnv = { ...process.env, PGURL: url };
  const firstError = (stderr) =>
    String(stderr)
      .split('\n')
      .find((line) => line.includes('ERROR:'))
      ?.slice(0, 200) ?? 'no detail';
  const query = (sql) => {
    const out = spawnSync('docker', psqlArgs(`-At -c "${sql}"`), {
      env: psqlEnv,
      encoding: 'utf8',
    });
    if (out.status !== 0) fail(`the query failed: ${firstError(out.stderr)}`);
    return out.stdout.trim();
  };
  const TABLES = "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'";
  if (query(TABLES) !== '0')
    fail('that project already has tables in public; nothing was restored.');
  query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
  console.log('remote-db: restoring (a few minutes)...');
  const pgRestore = spawn(
    'docker',
    [
      'run',
      '--rm',
      '-i',
      'postgres:17.11',
      'pg_restore',
      '--no-owner',
      '--no-privileges',
      '-f',
      '-',
    ],
    { stdio: ['pipe', 'pipe', 'inherit'] },
  );
  const psql = spawn('docker', psqlArgs(''), { env: psqlEnv, stdio: ['pipe', 'ignore', 'pipe'] });
  let psqlErr = '';
  psql.stderr.on('data', (chunk) => (psqlErr += chunk));
  psql.stdin.on('error', () => {}); // psql stopped early: its exit code reports it
  const exited = (child) => new Promise((resolve) => child.on('close', resolve));
  pgRestore.stdin.end(dec.stdout);
  pgRestore.stdout.pipe(cleanStream()).pipe(psql.stdin);
  const [restoreCode, psqlCode] = await Promise.all([exited(pgRestore), exited(psql)]);
  if (restoreCode !== 0) fail('pg_restore could not read the backup.');
  if (psqlCode !== 0) fail(`the restore stopped: ${firstError(psqlErr)}`);
  const tables = Number(query(TABLES));
  const migrations = Number(
    query('SELECT count(*) FROM \\"_prisma_migrations\\" WHERE finished_at IS NOT NULL'),
  );
  if (tables < 20 || migrations < 1) fail(`the restore looks incomplete (${tables} tables).`);
  console.log(`remote-db: restored ${tables} tables and ${migrations} migrations in ${minutes()}.`);
  const taken = dumpTime(basename(file));
  if (taken) {
    const hours = ((started - taken.getTime()) / 3_600_000).toFixed(1);
    console.log(
      `remote-db: the backup was taken ${taken.toISOString()}, ${hours} h before this restore ` +
        'started (the data lost if this were a real recovery).',
    );
  }
  console.log('Next: roles --ref (app_user), as in docs/runbooks/restore.md.');
  process.exit(0);
}

if (task === 'signin') {
  // The cut-over check "you sign in" (D-402) while no web app is hosted: signs in to the live API
  // with your own account, reads what a member and an admin read, and signs out. Prints only
  // status codes and your name and roles; the password goes to the API over HTTPS only.
  const API = 'https://ayoungvest-api.onrender.com/api/v1';
  const email = await ask('Your AyoungVest email: ');
  const password = await secret('Your AyoungVest password (not the database one): ', (v) =>
    v ? null : 'The password is empty.',
  );
  closeReader();
  const call = async (method, path, { body, cookie, csrfToken } = {}) => {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const json = await response.json().catch(() => null);
    return { status: response.status, json, setCookie: response.headers.getSetCookie() };
  };
  const signIn = await call('POST', '/auth/sign-in', { body: { email, password } });
  console.log(`  sign in               ${signIn.status}`);
  if (signIn.status !== 200) {
    fail(
      `sign-in was refused (${signIn.json?.error?.code ?? 'no code'}); nothing else was tried. ` +
        'Check the email and password; repeated tries are rate limited.',
    );
  }
  const cookie = signIn.setCookie
    .map((c) => c.split(';')[0])
    .filter((c) => c.startsWith('av_sid='))
    .join('; ');
  if (!cookie) fail('the API did not set a session cookie.');
  const session = await call('GET', '/auth/session', { cookie });
  const user = session.json?.data?.user;
  console.log(
    `  session               ${session.status}${user ? ` (${user.displayName ?? 'no name'}; roles: ${user.roles.join(', ')}; ${user.status})` : ''}`,
  );
  for (const path of ['/me/profile', '/me/following', '/me/followers', '/admin/users']) {
    const read = await call('GET', path, { cookie });
    console.log(`  GET ${path.padEnd(17)} ${read.status}`);
  }
  const out = await call('POST', '/auth/sign-out', {
    cookie,
    csrfToken: session.json?.data?.csrfToken ?? '',
  });
  console.log(`  sign out              ${out.status}`);
  console.log('Done. Nothing was changed except one sign-in and sign-out on your account.');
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
  // The app_user password is the one in Render's DATABASE_URL (made by roles).
  const { url: appUrl } = await passwordUrl(APP_LOGIN, 'app_user password: ');
  run(
    'npx',
    ['tsx', '--conditions=development', '--env-file-if-exists=.env', 'src/scripts/db-smoke.ts'],
    {
      DATABASE_URL: appUrl,
    },
  );
  process.exit(0);
}

// The owner login through the session pooler: the address is fixed, only the password is asked.
const { password: ownerPassword, url: ownerUrl } = await passwordUrl(
  OWNER_LOGIN,
  'Database password (from your password manager): ',
);
checkOwnerLogin(ownerUrl, ownerPassword);
// The same login for readers that can't check the certificate yet (D-400): Prisma's migration
// engine (migrate, and Render's MIGRATION_DATABASE_URL) and pg_dump (the backup secret).
const ownerPrismaUrl = poolerUrl(OWNER_LOGIN, ownerPassword, SSL.prisma);
const ownerLibpqUrl = poolerUrl(OWNER_LOGIN, ownerPassword, SSL.libpq);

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
    ['BACKUP_DATABASE_URL', ownerLibpqUrl],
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
  const app = new URL(poolerUrl(APP_LOGIN, randomBytes(24).toString('base64url')));
  run('node', ['scripts/db-roles.mjs', '--allow-remote'], {
    MIGRATION_DATABASE_URL: ownerUrl,
    DATABASE_URL: app.toString(),
  });
  // The smoke check with the new login (so its URL never has to be pasted back), tried again
  // while the pooler still has the old password (D-407).
  await smokeUntilAccepted(app.toString());
  if (rest.includes('--drill')) {
    console.log('\nDrill: app_user works on the restored database; nothing goes to Render.');
    process.exit(0);
  }
  // Both values for Render, one at a time (D-390). Save them in Render without deploying yet.
  await handOver(
    app.toString(),
    'the app_user connection string (transaction pooler, 6543)',
    'Render → ayoungvest-api → Environment → DATABASE_URL',
  );
  await handOver(
    ownerPrismaUrl,
    'the owner connection string (session pooler, 5432)',
    'Render → ayoungvest-api → Environment → MIGRATION_DATABASE_URL',
  );
  console.log(
    '\nDone. Both values are in Render (as you confirmed); the clipboard is empty. Running ' +
      'roles again makes a new app_user password, so Render would need the new value.',
  );
  process.exit(0);
}

if (task === 'owner-url') {
  // Only the owner URL for Render, again (D-401): no roles, no new app_user password.
  await handOver(
    ownerPrismaUrl,
    'the owner connection string (session pooler, 5432)',
    'Render → ayoungvest-api → Environment → MIGRATION_DATABASE_URL',
  );
  console.log('Done. The clipboard is empty. app_user was not changed.');
  process.exit(0);
}

const env = { DATABASE_URL: ownerUrl, MIGRATION_DATABASE_URL: ownerPrismaUrl };
if (task === 'migrate') {
  run('npx', ['--no-install', 'prisma', 'migrate', 'deploy'], env);
  process.exit(0);
}
if (task === 'seed') {
  run('npm', ['run', 'db:seed'], env);
  process.exit(0);
}

/** An account password: the sign-up length, and never the database password (D-403). */
const accountPassword = (v) =>
  v === ownerPassword
    ? 'That is the database password. Use your AyoungVest account password here.'
    : v.length >= 10 && v.length <= 128
      ? null
      : 'Use 10 to 128 characters.';
const accountScript = (script, args, extra = {}) =>
  run('npx', ['tsx', '--conditions=development', '--env-file-if-exists=.env', script, ...args], {
    ...env,
    ...extra,
  });

if (task === 'db-check') {
  // Does the live API read this database? (D-404) A snapshot, then another after Claude has
  // used the API; app_user connections and rising users counters mean yes. Read-only.
  const snapshot = () => run('node', ['scripts/db-activity.mjs'], { DATABASE_URL: ownerUrl });
  snapshot();
  for (;;) {
    console.log('\nTell Claude the lines above. When Claude says so, type again and press Enter');
    console.log('(or type quit to stop).');
    const answer = (await openReader().read('> ')).trim().toLowerCase();
    if (answer === 'quit') break;
    if (answer === 'again') snapshot();
  }
  process.exit(0);
}
if (task === 'account-check') {
  // What sign-in looks at for one email (D-403): exists, status, email confirmed, roles.
  const email = await ask('Email of the account: ');
  accountScript('src/scripts/account-password.ts', ['--check', '--email', email]);
  process.exit(0);
}
if (task === 'account-password') {
  // A new password for an existing account (D-403); its sessions end.
  const email = await ask('Email of the account: ');
  const password = await secret('New AyoungVest password (10–128 characters): ', accountPassword);
  const again = await secret('New password again: ');
  if (password !== again) fail('the passwords are different; nothing was changed.');
  accountScript('src/scripts/account-password.ts', ['--email', email], {
    ACCOUNT_PASSWORD: password,
  });
  process.exit(0);
}

// task === 'account'
const email = await ask('Email: ');
const name = await ask('Display name: ');
const password = await secret('Password (10–128 characters): ', accountPassword);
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
