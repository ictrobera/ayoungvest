// The backup key pair and opening a backup (PP1.14-Y6b, D-672). Run on your own computer, in
// your own terminal (it reads the keyboard directly), from apps/api:
//
//   node scripts/backup-keys.mjs new <folder>
//       Asks a passphrase twice (at least 16 characters, not shown), writes
//       <folder>/ayoungvest-backup-private.pem (encrypted with it) and prints the public key line
//       for the server's .env (BACKUP_PUBLIC_KEY=…). Keep the .pem file and the passphrase in
//       Bitwarden, then delete the file here; neither goes to the server.
//
//   node scripts/backup-keys.mjs open <backup.avb> --key <private.pem> [--out <file>]
//       Asks the passphrase and writes the decrypted file (default: the name without .avb):
//       a .sql.gz database dump or a .tar.gz of the files folder (restore.md).
import {
  createReadStream,
  createWriteStream,
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { stdin, stdout } from 'node:process';
import { pipeline } from 'node:stream/promises';

import { decryptStream, generateBackupKeys } from './backup-crypt.mjs';
import { createLineReader } from './terminal-input.mjs';

/** Decrypts `input` into `output`; the output appears only when the whole file checked out. */
export async function openBackup(input, output, privatePem, passphrase) {
  const part = `${output}.part`;
  try {
    await pipeline(
      createReadStream(input),
      decryptStream(privatePem, passphrase),
      createWriteStream(part, { mode: 0o600 }),
    );
  } catch (error) {
    rmSync(part, { force: true });
    throw error;
  }
  renameSync(part, output);
}

async function main() {
  const [task, target, ...rest] = process.argv.slice(2);
  const option = (name) => {
    const i = rest.indexOf(name);
    return i === -1 ? undefined : rest[i + 1];
  };
  if (!stdin.isTTY || !['new', 'open'].includes(task) || !target) {
    console.error(
      'Usage, in your own terminal: backup-keys.mjs new <folder> | open <file.avb> --key <pem>',
    );
    process.exit(2);
  }
  const reader = createLineReader({
    input: stdin,
    output: stdout,
    onCancel: () => process.exit(130),
  });
  try {
    if (task === 'new') {
      const file = join(resolve(target), 'ayoungvest-backup-private.pem');
      if (existsSync(file)) throw new Error(`${file} exists; move it away first`);
      const passphrase = await reader.read('New passphrase for the private key (not shown): ');
      stdout.write('\n');
      if ((await reader.read('The same passphrase again: ')) !== passphrase) {
        throw new Error('the passphrases differ');
      }
      stdout.write('\n');
      const { publicLine, privatePem } = generateBackupKeys(passphrase);
      writeFileSync(file, privatePem, { mode: 0o600 });
      console.log(
        `\nPrivate key: ${file} (store it and the passphrase in Bitwarden, then delete it here).`,
      );
      console.log(`\nFor the server's .env:\n\nBACKUP_PUBLIC_KEY=${publicLine}\n`);
    } else {
      const key = option('--key');
      if (!key) throw new Error('--key <private.pem> is needed');
      const out = option('--out') ?? target.replace(/\.avb$/, '');
      if (out === target) throw new Error('give --out: the file name has no .avb');
      const passphrase = await reader.read('Passphrase of the private key (not shown): ');
      stdout.write('\n');
      await openBackup(target, out, readFileSync(key, 'utf8'), passphrase);
      console.log(`backup-keys: opened ${out}`);
    }
  } finally {
    reader.close();
  }
}

if (process.argv[1] === import.meta.filename) {
  main().catch((error) => {
    const message = /bad decrypt|unsupported/i.test(error.message)
      ? 'the passphrase does not open this key'
      : error.message;
    console.error(`\nbackup-keys: ${message}`);
    process.exit(1);
  });
}
