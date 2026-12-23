import { pino, stdSerializers, stdTimeFunctions, type DestinationStream, type Logger } from 'pino';

import type { Config } from '../../config/env.js';

import { LogFile } from './log-file.js';

// Structured JSON logging (PM0.2-S02, MNT-02, D-168). Later phases append to REDACT_PATHS here.
const atDepths = (field: string) => [field, `*.${field}`, `*.*.${field}`];

export const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-csrf-token"]',
  'req.headers["x-av-proxy-secret"]', // the web relay's secret (D-416); also removed earlier
  'res.headers["set-cookie"]',
  ...atDepths('password'),
  ...atDepths('newPassword'),
  ...atDepths('token'),
  ...atDepths('csrfToken'),
  ...atDepths('email'), // D-168: emails are personal data
  'body.body', // messaging (plan §2.4)
  'messages[*].content', // AI (plan §2.4)
];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/** Safety net for free text (D-168): replaces email-like strings with "[email]". */
export const scrubEmails = (text: string): string => text.replace(EMAIL, '[email]');

export type { Logger };

export function createLogger(
  config: Pick<Config, 'LOG_LEVEL' | 'APP_VERSION'> &
    Partial<Pick<Config, 'LOG_FILE' | 'LOG_FILE_MAX_MB'>>,
  options: { service: 'api' | 'tick' | 'cli'; destination?: DestinationStream },
): Logger {
  // Only the API writes LOG_FILE (D-683): the tick's output already goes to its own log, and a
  // command's belongs on the terminal.
  const destination =
    options.destination ??
    (options.service === 'api' && config.LOG_FILE
      ? new LogFile(config.LOG_FILE, (config.LOG_FILE_MAX_MB ?? 10) * 1024 * 1024)
      : undefined);
  return pino(
    {
      level: config.LOG_LEVEL,
      base: { service: options.service, version: config.APP_VERSION },
      timestamp: stdTimeFunctions.isoTime,
      redact: { paths: REDACT_PATHS, censor: '[Redacted]' },
      serializers: {
        err: (err: Error) => {
          const out = stdSerializers.err(err);
          out.message = scrubEmails(out.message);
          if (out.stack) out.stack = scrubEmails(out.stack);
          return out;
        },
      },
      hooks: {
        logMethod(args, method) {
          const scrubbed = args.map((arg) => (typeof arg === 'string' ? scrubEmails(arg) : arg));
          method.apply(this, scrubbed as Parameters<typeof method>);
        },
      },
    },
    destination,
  );
}
