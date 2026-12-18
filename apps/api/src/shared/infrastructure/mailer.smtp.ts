import { createTransport } from 'nodemailer';

import { smtpTls, type Config } from '../../config/env.js';
import type { EmailMessage, Mailer } from '../application/ports.js';

import { assertDeliverableAddress } from './email/address.js';
import { MailDeliveryError } from './email/errors.js';

// SMTP mailer (PM0.2-S10): Mailpit locally, the cPanel mailbox on Yegara (PP1.14-Y4, D-661).
// Errors are reduced to the SMTP code, so the recipient (which servers often echo in their
// reply) never reaches logs or Sentry.

/** Short timeouts, so a server that doesn't answer can't hold a job tick for minutes. */
const TIMEOUTS = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 30_000 };
/** cPanel's own hourly cap answers 5xx; it clears within the hour, so it is retried (D-664). */
const HOURLY_CAP = /max(imum)? (e-?mails?|messages?) per hour/i;

type SmtpConfig = Pick<
  Config,
  'MAIL_SMTP_USER' | 'MAIL_SMTP_PASS' | 'MAIL_FROM' | 'MAIL_SMTP_TLS'
> & {
  MAIL_SMTP_HOST: string;
  MAIL_SMTP_PORT: number;
};

export function classifySmtpError(error: unknown): MailDeliveryError {
  const { code, responseCode, response } = (error ?? {}) as {
    code?: string;
    responseCode?: number;
    response?: unknown;
  };
  const label = `SMTP ${responseCode ?? code ?? 'error'}`;
  if (code === 'EAUTH' || responseCode === 530 || responseCode === 535) {
    return new MailDeliveryError('configuration', `${label}: authentication failed`);
  }
  // A certificate that doesn't match or a server without STARTTLS: every send would fail.
  const message = error instanceof Error ? error.message : '';
  if (code === 'ETLS' || (code === 'ESOCKET' && /certificate|self[- ]signed/i.test(message))) {
    return new MailDeliveryError('configuration', `${label}: TLS failed`);
  }
  if (typeof responseCode === 'number' && responseCode >= 500) {
    if (typeof response === 'string' && HOURLY_CAP.test(response)) {
      return new MailDeliveryError('retryable', `${label}: hourly limit reached`);
    }
    return new MailDeliveryError('permanent', `${label}: rejected`);
  }
  return new MailDeliveryError('retryable', `${label}: temporary failure`);
}

export class SmtpMailer implements Mailer {
  private readonly transport: ReturnType<typeof createTransport>;

  constructor(private readonly config: SmtpConfig) {
    const tls = smtpTls(config.MAIL_SMTP_TLS, config.MAIL_SMTP_PORT);
    this.transport = createTransport({
      host: config.MAIL_SMTP_HOST,
      port: config.MAIL_SMTP_PORT,
      secure: tls === 'implicit',
      requireTLS: tls === 'starttls',
      // Checked against the host name: never turned off (D-661).
      tls: { rejectUnauthorized: true, minVersion: 'TLSv1.2' },
      ...TIMEOUTS,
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
