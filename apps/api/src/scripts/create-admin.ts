import { adminUsersService } from '../modules/admin/index.js';

import { argValue, isMain, runCli, UsageError, type CliDeps } from './cli.js';

// `npm run admin:create -w @ayoungvest/api -- --email <email>` (PP1.2-S02, plan T7, D-e): makes an
// existing active, verified account the first admin. Audited as `system` with the reason
// "bootstrap first admin". Fails if the account is missing, unverified or already an admin.
export async function createAdmin(deps: CliDeps, args: readonly string[]): Promise<string> {
  const email = argValue(args, 'email');
  if (!email) throw new UsageError('usage: npm run admin:create -- --email <email>');
  const { id } = await adminUsersService(deps).bootstrapAdmin(email);
  return `account ${id} is now an admin.`;
}

if (isMain(import.meta.url)) {
  await runCli('admin:create', (deps) => createAdmin(deps, process.argv.slice(2)));
}
