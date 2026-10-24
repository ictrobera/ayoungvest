import type { Config } from '../../config/env.js';
import type { EmailMessage, Mailer } from '../application/ports.js';

import { assertDeliverableAddress } from './email/address.js';
import { MailDeliveryError } from './email/errors.js';

// Resend mailer through its REST API with `fetch` (PM0.2-S10, A-4, D-184): no SDK, a 10 s
// timeout, and the job's idempotency key as Resend's Idempotency-Key so a retried request can't
// send twice. Errors carry the status and Resend's error name only, never the key or recipient.

const ENDPOINT = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;

type ResendConfig = Pick<Config, 'MAIL_FROM'> & { RESEND_API_KEY: string };

export function classifyResendStatus(status: number, errorName: string): MailDeliveryError {
  const label = `Resend ${status}${errorName ? ` ${errorName}` : ''}`;
  if (status === 401 || status === 403) return new MailDeliveryError('configuration', label);
  if (status === 429 || status >= 500) return new MailDeliveryError('retryable', label);
  return new MailDeliveryError('permanent', label);
}

export class ResendMailer implements Mailer {
  constructor(
    private readonly config: ResendConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    assertDeliverableAddress(message.to);
    let response: Response;
    try {
      response = await this.fetchFn(ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.config.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
          ...(message.idempotencyKey ? { 'Idempotency-Key': message.idempotencyKey } : {}),
        },
        body: JSON.stringify({
          from: this.config.MAIL_FROM,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
          ...(message.headers ? { headers: message.headers } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      const timedOut = (error as { name?: string }).name === 'TimeoutError';
      throw new MailDeliveryError(
        'retryable',
        timedOut ? 'Resend timeout' : 'Resend network error',
      );
    }
    if (response.ok) return;
    let errorName = '';
    try {
      const body = (await response.json()) as { name?: unknown };
      if (typeof body.name === 'string' && /^[a-z_]{1,64}$/.test(body.name)) errorName = body.name;
    } catch {
      // Not JSON: the status alone is enough.
    }
    throw classifyResendStatus(response.status, errorName);
  }
}
