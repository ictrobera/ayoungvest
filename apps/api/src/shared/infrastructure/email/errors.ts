// Mail delivery failures (PM0.2-S10, D-184). Messages never contain the recipient, the body or a
// key. `retryable`: try again (429, 5xx, network); `permanent`: this email can never be sent
// (bad address, 4xx validation); `configuration`: every email will fail (401/403, SMTP auth).
export type MailFailureKind = 'retryable' | 'permanent' | 'configuration';

export class MailDeliveryError extends Error {
  override readonly name = 'MailDeliveryError';

  constructor(
    readonly kind: MailFailureKind,
    message: string,
  ) {
    super(message);
  }
}
