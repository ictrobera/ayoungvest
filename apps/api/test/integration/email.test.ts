import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { loadConfig } from '../../src/config/env.js';
import { SmtpMailer } from '../../src/shared/infrastructure/mailer.smtp.js';

// Email delivery (PM0.2-S10 part A): the SMTP adapter against Mailpit.

const MAILPIT = 'http://localhost:8025/api/v1';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check: () => boolean | Promise<boolean>, timeoutMs = 5_000) {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > timeoutMs) throw new Error('waitFor timed out');
    await sleep(25);
  }
}

describe('SmtpMailer (real Mailpit)', () => {
  it('delivers a message with HTML and text parts', async () => {
    await fetch(`${MAILPIT}/messages`, { method: 'DELETE' });
    const subject = `S10 smtp ${randomUUID()}`;
    await new SmtpMailer(loadConfig()).send({
      to: 'abebe+smtp@example.com',
      subject,
      html: '<p>Hello <b>HTML</b></p>',
      text: 'Hello text',
    });

    let id: string | undefined;
    await waitFor(async () => {
      const list = (await (await fetch(`${MAILPIT}/messages`)).json()) as {
        messages: { ID: string; Subject: string }[];
      };
      id = list.messages.find((m) => m.Subject === subject)?.ID;
      return id !== undefined;
    });
    const message = (await (await fetch(`${MAILPIT}/message/${id}`)).json()) as {
      HTML: string;
      Text: string;
      To: { Address: string }[];
    };
    expect(message.To.map((t) => t.Address)).toEqual(['abebe+smtp@example.com']);
    expect(message.HTML).toContain('<b>HTML</b>');
    expect(message.Text.trim()).toBe('Hello text');
  }, 20_000); // the first SMTP connection after Mailpit starts can be slow
});
