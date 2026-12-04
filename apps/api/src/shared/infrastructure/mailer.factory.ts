import type { Config } from '../../config/env.js';
import { isPlaceholderValue } from '../../config/preview.js';
import type { Mailer } from '../application/ports.js';

import { MailDeliveryError } from './email/errors.js';
import { ResendMailer } from './mailer.resend.js';
import { SmtpMailer } from './mailer.smtp.js';

// Picks the mail adapter from MAIL_PROVIDER (PM0.2-S10). Config validation guarantees
// RESEND_API_KEY when the provider is resend, and the SMTP host and port when it is smtp.
export function createMailer(config: Config): Mailer {
  if (config.MAIL_PROVIDER === 'resend') {
    return new ResendMailer({
      MAIL_FROM: config.MAIL_FROM,
      RESEND_API_KEY: config.RESEND_API_KEY ?? '',
    });
  }
  const { MAIL_SMTP_HOST: host, MAIL_SMTP_PORT: port } = config;
  // Placeholder settings (no Resend account yet, or a preview): fail loudly, never pretend (D-189).
  // Config validation requires both for smtp (D-592); the check keeps the types honest.
  if (!host || !port || isPlaceholderValue(host)) return notConfiguredMailer;
  return new SmtpMailer({ ...config, MAIL_SMTP_HOST: host, MAIL_SMTP_PORT: port });
}

const notConfiguredMailer: Mailer = {
  send: () => Promise.reject(new MailDeliveryError('configuration', 'email not configured')),
};
