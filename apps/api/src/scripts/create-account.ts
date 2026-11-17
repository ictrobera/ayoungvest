import { signUpDocumentTypes, signUpRequestSchema } from '@ayoungvest/shared';

import { adminUsersService } from '../modules/admin/index.js';
import { Argon2PasswordHasher } from '../modules/identity/infrastructure/argon2.hasher.js';
import { newId } from '../shared/domain/ids.js';
import { asPrismaTx } from '../shared/infrastructure/prisma.js';

import { argValue, isMain, runCli, UsageError, type CliDeps } from './cli.js';

// A verified account on a hosted database, for the founder and the team (D-387). Run only through
// `node scripts/remote-db.mjs account [--admin]`, which asks for the password without showing it
// and passes it in ACCOUNT_PASSWORD (never on the command line, never logged). The account is
// what a sign-up would create (name, email, Argon2 hash, member role, profile, the consents to the
// current legal documents), with the email already confirmed. `--admin` then makes it an admin
// the audited bootstrap way (`admin:create`). Never for the e2e test accounts (D-387).

const LOCALE = 'en';
const USAGE =
  'usage: node scripts/remote-db.mjs account [--admin]  (asks for email, name and password)';

export async function createAccount(
  deps: CliDeps,
  args: readonly string[],
  password: string | undefined,
): Promise<string> {
  const email = argValue(args, 'email');
  const name = argValue(args, 'name');
  if (!email || !name || !password) throw new UsageError(USAGE);
  if (/^e2e[-.]/i.test(email)) throw new UsageError('e2e test accounts stay local (D-387).');
  const checked = signUpRequestSchema.shape;
  const parsedEmail = checked.email.safeParse(email);
  const parsedName = checked.name.safeParse(name);
  if (!parsedEmail.success) throw new UsageError('that email address is not valid.');
  if (!parsedName.success) throw new UsageError('the display name must be 1 to 100 characters.');
  if (!checked.password.safeParse(password).success) {
    throw new UsageError('the password must be 10 to 128 characters.');
  }
  const { prisma, tx, clock } = deps;
  // The same key as sign-up and admin:create.
  const emailNormalized = parsedEmail.data.trim().toLowerCase();
  if (await prisma.user.findUnique({ where: { emailNormalized }, select: { id: true } })) {
    throw new UsageError('an account with that email already exists; nothing was changed.');
  }
  // The current published version of each document a sign-up accepts.
  const documents = await prisma.legalDocument.findMany({
    where: { locale: LOCALE, type: { in: [...signUpDocumentTypes] } },
    orderBy: { publishedAt: 'desc' },
    select: { type: true, version: true },
  });
  const version = (type: string) => documents.find((d) => d.type === type)?.version;
  if (signUpDocumentTypes.some((type) => !version(type))) {
    throw new UsageError('the legal documents are missing; run `remote-db.mjs seed` first.');
  }
  const passwordHash = await new Argon2PasswordHasher().hash(password);
  const id = newId();
  const now = clock.now();
  await tx.run(async (t) => {
    const db = asPrismaTx(t);
    await db.user.create({
      data: {
        id,
        email: parsedEmail.data,
        emailNormalized,
        passwordHash,
        emailVerifiedAt: now,
        locale: LOCALE,
        roles: { create: { role: 'member' } },
        profile: { create: { displayName: parsedName.data } },
      },
    });
    const consent = (kind: string, documentVersion: string) => ({
      id: newId(),
      userId: id,
      kind,
      documentVersion,
      grantedAt: now,
    });
    await db.consent.createMany({
      data: [
        consent('terms', version('terms')!),
        consent('privacy', version('privacy')!),
        consent('code_of_conduct', version('code_of_conduct')!),
        // Data hosting is consented to under the Privacy Notice's version (A-12).
        consent('data_hosting', version('privacy')!),
      ],
    });
  });
  if (args.includes('--admin')) await adminUsersService(deps).bootstrapAdmin(emailNormalized);
  return `account ${id} created${args.includes('--admin') ? ' as an admin' : ''}; sign in with it now.`;
}

if (isMain(import.meta.url)) {
  const password = process.env.ACCOUNT_PASSWORD;
  delete process.env.ACCOUNT_PASSWORD;
  await runCli('account', (deps) => createAccount(deps, process.argv.slice(2), password));
}
