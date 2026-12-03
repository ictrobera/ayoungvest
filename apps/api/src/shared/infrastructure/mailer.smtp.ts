import { createTransport } from 'nodemailer';

import type { Config } from '../../config/env.js';
import type { EmailMessage, Mailer } from '../application/ports.js';

import { assertDeliverableAddress } from './email/address.js';
import { MailDeliveryError } from './email/errors.js';

// SMTP mailer (PM0.2-S10): Mailpit locally. Errors are reduced to the SMTP code, so the
// recipient (which servers often echo in their reply) never reaches logs or Sentry.

type SmtpConfig = Pick<Config, 'MAIL_SMTP_USER' | 'MAIL_SMTP_PASS' | 'MAIL_FROM'> & {
  MAIL_SMTP_HOST: string;
  MAIL_SMTP_PORT: number;
};

export function classifySmtpError(error: unknown): MailDeliveryError {
  const { code, responseCode } = (error ?? {}) as { code?: string; responseCode?: number };
  const label = `SMTP ${responseCode ?? code ?? 'error'}`;
  if (code === 'EAUTH' || responseCode === 530 || responseCode === 535) {
    return new MailDeliveryError('configuration', `${label}: authentication failed`);
  }
  if (typeof responseCode === 'number' && responseCode >= 500) {
    return new MailDeliveryError('permanent', `${label}: rejected`);
  }
  return new MailDeliveryError('retryable', `${label}: temporary failure`);
}

export class SmtpMailer implements Mailer {
  private readonly transport: ReturnType<typeof createTransport>;

  constructor(private readonly config: SmtpConfig) {
    this.transport = createTransport({
      host: config.MAIL_SMTP_HOST,
      port: config.MAIL_SMTP_PORT,
      secure: config.MAIL_SMTP_PORT === 465,
      ...(config.MAIL_SMTP_USER
        ? { auth: { user: config.MAIL_SMTP_USER, pass: config.MAIL_SMTP_PASS ?? '' } }
        : {}),
    });
  }

  async send(message: EmailMessage): Promise<void> {
    assertDeliverableAddress(message.to);
    try {
      await this.transport.sendMail({
        from: this.config.MAIL_FROM,
        to: { name: '', address: message.to },
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(message.headers ? { headers: message.headers } : {}),
      });
    } catch (error) {
      throw classifySmtpError(error);
    }
  }
}
