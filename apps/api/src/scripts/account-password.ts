import { signUpRequestSchema } from '@ayoungvest/shared';

import { Argon2PasswordHasher } from '../modules/identity/infrastructure/argon2.hasher.js';
import { asPrismaTx } from '../shared/infrastructure/prisma.js';

import { argValue, isMain, runCli, UsageError, type CliDeps } from './cli.js';

// An account's state, and a new password for it, on the live database (D-403). On Yegara, over
// SSH in ~/ayoungvest-api: `node --env-file=.env dist/scripts/account-password.js --email <email>
// [--check]`, the new password in ACCOUNT_PASSWORD (read with `read -s`, never on the command line,
// never logged; Y11, D-684). Reports only what sign-in looks at: whether the account exists,
// its status, whether the email is confirmed, and its roles. A new password signs the account
// out everywhere. Never for the e2e test accounts (D-387).

const USAGE =
  'usage: account-password.js --email <email> [--check]  (the new password in ACCOUNT_PASSWORD)';

async function findAccount(deps: CliDeps, args: readonly string[]) {
  const email = argValue(args, 'email');
  if (!email) throw new UsageError(USAGE);
  if (/^e2e[-.]/i.test(email)) throw new UsageError('e2e test accounts stay local (D-387).');
  const emailNormalized = email.trim().toLowerCase(); // the same key as sign-up and sign-in
  const user = await deps.prisma.user.findUnique({
    where: { emailNormalized },
    select: {
      id: true,
      status: true,
      emailVerifiedAt: true,
      passwordHash: true,
      roles: { select: { role: true } },
    },
  });
  if (!user) throw new UsageError('no account with that email; nothing was changed.');
  const state =
    `account ${user.id}: status ${user.status}; email ` +
    `${user.emailVerifiedAt ? 'confirmed' : 'NOT confirmed'}; roles ` +
    `${user.roles.map((r) => r.role).join(', ') || 'none'}; ` +
    `${user.passwordHash ? 'has a password' : 'NO password'}`;
  return { user, state };
}

/** What sign-in looks at, for one email. Changes nothing. */
export async function checkAccount(deps: CliDeps, args: readonly string[]): Promise<string> {
  return (await findAccount(deps, args)).state;
}

/** Sets a new password (the sign-up rules) and ends the account's sessions. */
export async function setAccountPassword(
  deps: CliDeps,
  args: readonly string[],
  password: string | undefined,
): Promise<string> {
  if (!password || !signUpRequestSchema.shape.password.safeParse(password).success) {
    throw new UsageError('the password must be 10 to 128 characters.');
  }
  const { user, state } = await findAccount(deps, args);
  const passwordHash = await new Argon2PasswordHasher().hash(password);
  let ended = 0;
  await deps.tx.run(async (t) => {
    const db = asPrismaTx(t);
    await db.user.update({ where: { id: user.id }, data: { passwordHash } });
    ended = (await db.session.deleteMany({ where: { userId: user.id } })).count;
  });
  return `${state}. New password set; ${ended} session(s) ended. Sign in with it now.`;
}

if (isMain(import.meta.url)) {
  const password = process.env.ACCOUNT_PASSWORD;
  delete process.env.ACCOUNT_PASSWORD;
  const args = process.argv.slice(2);
  await runCli(args.includes('--check') ? 'account-check' : 'account-password', (deps) =>
    args.includes('--check') ? checkAccount(deps, args) : setAccountPassword(deps, args, password),
  );
}
