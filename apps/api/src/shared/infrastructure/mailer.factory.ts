import type { Config } from '../../config/env.js';
import type { Mailer } from '../application/ports.js';

import { SmtpMailer } from './mailer.smtp.js';

// Email goes out through SMTP (PM0.2-S10; the only adapter since Y11, D-684): Mailpit locally,
// the Yegara mailbox in production (PP1.14-Y4, D-661).
export function createMailer(config: Config): Mailer {
  return new SmtpMailer(config);
}
