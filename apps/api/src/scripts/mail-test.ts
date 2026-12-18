import { smtpTls, type Config } from '../config/env.js';
import { normalizeEmail } from '../modules/identity/domain/user.js';
import type { Mailer } from '../shared/application/ports.js';
import { isDeliverableAddress } from '../shared/infrastructure/email/address.js';
import { MailSendLimit } from '../shared/infrastructure/email/send-limit.js';
import { createMailer } from '../shared/infrastructure/mailer.factory.js';

import { argValue, isMain, runCli, UsageError, type CliDeps } from './cli.js';
import { loadCliConfig } from './cli.js';

// One test email through the configured mail server (PP1.14-Y4, D-665), run on the server after a
// deploy: `npm run mail:test -- --to <address>`. Only to an address that isn't a member's; it takes
// a slot of the hourly limit like any email. It prints the provider and how the connection is
// protected, never the host, the login, the password or the address.

// Text pending Sabona's approval (D-665).
export const TEST_EMAIL = {
  subject: 'AyoungVest test email',
  text: 'This is a test email from the AyoungVest server. It shows that outgoing email works. You don’t need to do anything.',
};

type Deps = CliDeps & {
  mailer: Mailer;
  limit: Pick<MailSendLimit, 'take' | 'used' | 'limit'>;
  config: Pick<Config, 'MAIL_PROVIDER' | 'MAIL_SMTP_TLS' | 'MAIL_SMTP_PORT' | 'MAIL_SMTP_USER'>;
};

export async function mailTest(deps: Deps, args: readonly string[]): Promise<string> {
  const to = argValue(args, 'to');
  if (!to || !isDeliverableAddress(to)) throw new UsageError('usage: mail:test --to <address>');
  const member = await deps.prisma.user.findUnique({
    where: { emailNormalized: normalizeEmail(to) },
    select: { id: true },
  });
  if (member) throw new UsageError('that address belongs to a member; use one of your own.');
  if (!(await deps.limit.take(true))) {
    throw new UsageError('the hourly email limit is reached; try again later.');
  }
  await deps.mailer.send({
    to,
    subject: TEST_EMAIL.subject,
    text: TEST_EMAIL.text,
    html: `<p>${TEST_EMAIL.text}</p>`,
  });
  const { config } = deps;
  const how =
    config.MAIL_PROVIDER === 'smtp'
      ? `smtp, ${
          {
            implicit: 'TLS',
            starttls: 'STARTTLS',
            off: 'no TLS',
          }[smtpTls(config.MAIL_SMTP_TLS, config.MAIL_SMTP_PORT)]
        }, ${config.MAIL_SMTP_USER ? 'signed in' : 'no login'}`
      : config.MAIL_PROVIDER;
  return `sent (${how}); ${await deps.limit.used()} of ${deps.limit.limit} emails this hour.`;
}

if (isMain(import.meta.url)) {
  const config = loadCliConfig();
  await runCli('mail:test', (deps) =>
    mailTest(
      {
        ...deps,
        config,
        mailer: createMailer(config),
        limit: new MailSendLimit(deps.prisma, config.MAIL_HOURLY_LIMIT),
      },
      process.argv.slice(2),
    ),
  );
}
