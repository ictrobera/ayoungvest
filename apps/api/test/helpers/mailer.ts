import type { EmailMessage, Mailer } from '../../src/shared/application/ports.js';

// Captures emails instead of sending them (PM0.2-S10, plan §2.6).
export class FakeMailer implements Mailer {
  readonly sent: EmailMessage[] = [];
  /** Set to make the next sends fail. */
  failWith: Error | undefined;

  async send(message: EmailMessage): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.sent.push(message);
  }

  last(): EmailMessage | undefined {
    return this.sent.at(-1);
  }

  clear(): void {
    this.sent.length = 0;
  }
}
