import { describe, expect, it } from 'vitest';

import { connectionLog, describeError } from './connection-log.js';

function setup() {
  let now = 0;
  const lines: { level: string; obj: Record<string, unknown>; msg: string }[] = [];
  const logger = {
    warn: (obj: Record<string, unknown>, msg: string) => lines.push({ level: 'warn', obj, msg }),
    info: (obj: Record<string, unknown>, msg: string) => lines.push({ level: 'info', obj, msg }),
  };
  const log = connectionLog(logger, 'postgres', { now: () => now });
  return { log, lines, at: (ms: number) => (now = ms) };
}

describe('connectionLog', () => {
  it('logs the first failure, then at most once a minute, then one reconnect line', () => {
    const { log, lines, at } = setup();
    log.recovered(); // nothing failed yet: silent
    at(0);
    log.failed(new Error('connect ECONNREFUSED 127.0.0.1:6379'));
    at(5_000);
    log.failed(new Error('again'));
    at(59_999);
    log.failed(new Error('again'));
    at(60_000);
    log.failed(new Error('still down'));
    at(61_000);
    log.recovered();
    log.recovered();

    expect(lines).toEqual([
      {
        level: 'warn',
        obj: { connection: 'postgres', reason: 'connect ECONNREFUSED 127.0.0.1:6379' },
        msg: 'postgres connection error',
      },
      {
        level: 'warn',
        obj: { connection: 'postgres', reason: 'still down' },
        msg: 'postgres connection error',
      },
      { level: 'info', obj: { connection: 'postgres' }, msg: 'postgres reconnected' },
    ]);
  });

  it('starts over after a recovery', () => {
    const { log, lines, at } = setup();
    expect(log.isDown()).toBe(false);
    log.failed(new Error('a'));
    expect(log.isDown()).toBe(true);
    log.recovered();
    expect(log.isDown()).toBe(false);
    at(1_000);
    log.failed(new Error('b'));
    expect(lines.map((l) => l.msg)).toEqual([
      'postgres connection error',
      'postgres reconnected',
      'postgres connection error',
    ]);
  });
});

describe('describeError', () => {
  it('uses the message only, never the stack', () => {
    expect(describeError(new Error('boom'))).toBe('boom');
  });

  it('joins the messages of an AggregateError (IPv4 + IPv6 connection attempts)', () => {
    const error = new AggregateError(
      [
        new Error('connect ECONNREFUSED ::1:6379'),
        new Error('connect ECONNREFUSED 127.0.0.1:6379'),
      ],
      '',
    );
    expect(describeError(error)).toBe(
      'connect ECONNREFUSED ::1:6379; connect ECONNREFUSED 127.0.0.1:6379',
    );
  });

  it('keeps the last line of a multi-line message', () => {
    expect(describeError(new Error("\nInvalid call:\n\nCan't reach database server at db"))).toBe(
      "Can't reach database server at db",
    );
  });

  it('stringifies non-errors', () => {
    expect(describeError('plain')).toBe('plain');
  });
});
