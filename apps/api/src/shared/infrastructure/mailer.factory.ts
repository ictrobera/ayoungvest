import type { Config } from '../../config/env.js';
import type { Mailer } from '../application/ports.js';

import { ResendMailer } from './mailer.resend.js';
import { SmtpMailer } from './mailer.smtp.js';

// Picks the mail adapter from MAIL_PROVIDER (PM0.2-S10). Config validation guarantees
// RESEND_API_KEY when the provider is resend.
export function createMailer(config: Config): Mailer {
  if (config.MAIL_PROVIDER === 'resend') {
    return new ResendMailer({
      MAIL_FROM: config.MAIL_FROM,
      RESEND_API_KEY: config.RESEND_API_KEY ?? '',
    });
  }
  return new SmtpMailer(config);
}
