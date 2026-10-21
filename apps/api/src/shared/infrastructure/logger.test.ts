import { Writable } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { REDACT_PATHS, createLogger, scrubEmails } from './logger.js';

function capture() {
  const lines: Record<string, unknown>[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _enc, done) {
      for (const line of chunk.toString().split('\n').filter(Boolean)) lines.push(JSON.parse(line));
      done();
    },
  });
  const logger = createLogger(
    { LOG_LEVEL: 'info', APP_VERSION: 'test-1' },
    { service: 'api', destination },
  );
  return { logger, lines };
}

describe('createLogger', () => {
  it('redacts password and cookie (T2)', () => {
    const { logger, lines } = capture();
    logger.info({ password: 'x', req: { headers: { cookie: 'c' } } }, 'login');
    expect(lines[0]).toMatchObject({
      password: '[Redacted]',
      req: { headers: { cookie: '[Redacted]' } },
    });
  });

  it('redacts nested passwords and tokens (depths 1-2)', () => {
    const { logger, lines } = capture();
    logger.info({ user: { password: 'x' }, a: { b: { token: 't' } }, c: { newPassword: 'n' } });
    expect(lines[0]).toMatchObject({
      user: { password: '[Redacted]' },
      a: { b: { token: '[Redacted]' } },
      c: { newPassword: '[Redacted]' },
    });
  });

  it('redacts csrfToken, message bodies and AI message contents', () => {
    const { logger, lines } = capture();
    logger.info({
      csrfToken: 'x',
      body: { body: 'secret message' },
      messages: [{ content: 'ai text' }],
    });
    expect(lines[0]).toMatchObject({
      csrfToken: '[Redacted]',
      body: { body: '[Redacted]' },
      messages: [{ content: '[Redacted]' }],
    });
  });

  it('redacts email fields at depths 0-2 (D-168) but keeps user IDs', () => {
    const { logger, lines } = capture();
    logger.info({
      email: 'a@b.co',
      user: { email: 'c@d.co', id: 'u_123' },
      x: { y: { email: 'e@f.co' } },
    });
    expect(lines[0]).toMatchObject({
      email: '[Redacted]',
      user: { email: '[Redacted]', id: 'u_123' },
      x: { y: { email: '[Redacted]' } },
    });
  });

  it('scrubs email-like strings from messages and error messages (D-168)', () => {
    const { logger, lines } = capture();
    logger.info('sent welcome mail to jane.doe@example.org');
    logger.error({ err: new Error('no account for bob+test@mail.example.et') }, 'lookup failed');
    const text = JSON.stringify(lines);
    expect(text).not.toContain('jane.doe@example.org');
    expect(text).not.toContain('bob+test@mail.example.et');
    expect(lines[0]?.msg).toBe('sent welcome mail to [email]');
  });

  it('keeps non-sensitive fields', () => {
    const { logger, lines } = capture();
    logger.info({ route: '/api/v1/health', count: 3 });
    expect(lines[0]).toMatchObject({ route: '/api/v1/health', count: 3 });
  });

  it('writes JSON lines with level, ISO time, service and version', () => {
    const { logger, lines } = capture();
    logger.info('hello');
    expect(lines[0]).toMatchObject({ level: 30, service: 'api', version: 'test-1', msg: 'hello' });
    expect(String(lines[0]?.time)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('exports REDACT_PATHS including the plan paths', () => {
    expect(REDACT_PATHS).toEqual(
      expect.arrayContaining([
        'req.headers.cookie',
        'req.headers.authorization',
        '*.password',
        'body.body',
      ]),
    );
  });
});

describe('scrubEmails', () => {
  it('replaces every email-like string', () => {
    expect(scrubEmails('a@b.co and c.d+e@f.example.et')).toBe('[email] and [email]');
    expect(scrubEmails('no email here')).toBe('no email here');
  });
});
