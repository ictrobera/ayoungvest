import type { Config } from '../../config/env.js';
import { isPlaceholderValue } from '../../config/preview.js';
import type { Mailer } from '../application/ports.js';

import { MailDeliveryError } from './email/errors.js';
import { ResendMailer } from './mailer.resend.js';
import { SmtpMailer } from './mailer.smtp.js';

// Picks the mail adapter from MAIL_PROVIDER (PM0.2-S10). Config validation guarantees
// RESEND_API_KEY when the provider is resend.
export function createMailer(config: Config): Mailer {
  // Placeholder settings (no Resend account yet, or a preview): fail loudly, never pretend (D-189).
  if (config.MAIL_PROVIDER === 'smtp' && isPlaceholderValue(config.MAIL_SMTP_HOST)) {
    return notConfiguredMailer;
  }
  if (config.MAIL_PROVIDER === 'resend') {
    return new ResendMailer({
      MAIL_FROM: config.MAIL_FROM,
      RESEND_API_KEY: config.RESEND_API_KEY ?? '',
    });
  }
  return new SmtpMailer(config);
}

const notConfiguredMailer: Mailer = {
  send: () => Promise.reject(new MailDeliveryError('configuration', 'email not configured')),
};
