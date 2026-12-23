import { buildContainer, type Container } from '../container.js';
import { normalizeEmail } from '../modules/identity/domain/user.js';
import { accountPurgeService } from '../modules/privacy/index.js';
import { registerPrivacyHooks } from '../modules/privacy-hooks.js';

import { argValue, isMain, loadCliConfig, UsageError } from './cli.js';

// `npm run privacy:redelete -- --email <address> [--email <address> …] --operator "<name and
// reason>" [--dry-run]` (PP1.14-Y9, D-682; restore.md A4): after a restore, deletes again, at once
// and quietly, the accounts their owners had deleted after the backup was taken (found through the
// deletion emails in cPanel's Track Delivery). No email goes out: the member already had theirs.
// Each is audited as the system with the operator's note. Run it on the restored database before
// the cron tick runs again, so the sweep doesn't email anyone whose deletion the backup held.

const USAGE =
  'usage: npm run privacy:redelete -- --email <address> [--email <address> …] ' +
  '--operator "<name and reason>" [--dry-run]';

/** Every value after an `--email`. */
const emailsIn = (args: readonly string[]) =>
  args.flatMap((arg, i) => (arg === '--email' && args[i + 1] ? [args[i + 1]!] : []));

export async function privacyRedelete(container: Container, args: readonly string[]) {
  const emails = [...new Set(emailsIn(args).map(normalizeEmail))];
  const operator = argValue(args, 'operator')?.trim();
  if (emails.length === 0 || !operator || operator.length < 5) throw new UsageError(USAGE);
  // Every module's eraser, as the tick registers them.
  registerPrivacyHooks(container);
  const service = accountPurgeService(container);
  const lines: string[] = [];
  for (const email of emails) {
    if (args.includes('--dry-run')) {
      const found = await service.accountFor(email);
      lines.push(`${email}: ${found ? `would delete ${found.id}` : 'no account (nothing to do)'}`);
    } else {
      const done = await service.redeleteAfterRestore(email, operator);
      lines.push(`${email}: ${done ? 'deleted again, no email' : 'no account (nothing to do)'}`);
    }
  }
  return lines.join('\n');
}

if (isMain(import.meta.url)) {
  const container = buildContainer(loadCliConfig(), { service: 'cli' });
  try {
    const text = await privacyRedelete(container, process.argv.slice(2));
    console.log(text.replace(/^/gm, 'privacy:redelete: '));
  } catch (error) {
    console.error(`privacy:redelete: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  } finally {
    await container.lifecycle.shutdown();
  }
}
