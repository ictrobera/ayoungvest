import { mkdtempSync, readFileSync, renameSync, statSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { LogFile } from './log-file.js';
import { createLogger } from './logger.js';

// PP1.14-Y10, D-683: the API's log as a file on Yegara.
describe('LogFile', () => {
  const dirs: string[] = [];
  const tempFile = () => {
    const dir = mkdtempSync(join(tmpdir(), 'av-log-'));
    dirs.push(dir);
    return join(dir, 'logs', 'api.log');
  };
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('appends lines to a new owner-only file in a new folder', () => {
    const path = tempFile();
    const log = new LogFile(path, 1000);
    log.write('{"a":1}\n');
    new LogFile(path, 1000).write('{"b":2}\n');
    expect(readFileSync(path, 'utf8')).toBe('{"a":1}\n{"b":2}\n');
    expect(statSync(path).mode & 0o777).toBe(0o600);
  });

  it('moves the file aside when full, keeping one old file', () => {
    let now = 0;
    const path = tempFile();
    const log = new LogFile(path, 20, () => now);
    log.write('1234567890123456789\n'); // 20 bytes: checked before the next line
    now += 10_000;
    log.write('second\n');
    expect(readFileSync(`${path}.1`, 'utf8')).toBe('1234567890123456789\n');
    expect(readFileSync(path, 'utf8')).toBe('second\n');
    log.write('x'.repeat(30) + '\n');
    now += 10_000;
    log.write('third\n');
    expect(readFileSync(`${path}.1`, 'utf8')).toBe('second\n' + 'x'.repeat(30) + '\n');
    expect(readFileSync(path, 'utf8')).toBe('third\n');
  });

  it("follows another process's move within 10 seconds", () => {
    let now = 0;
    const path = tempFile();
    const log = new LogFile(path, 1000, () => now);
    log.write('a\n');
    renameSync(path, `${path}.1`);
    log.write('b\n'); // not checked yet: still the moved file
    now += 10_000;
    log.write('c\n');
    expect(readFileSync(`${path}.1`, 'utf8')).toBe('a\nb\n');
    expect(readFileSync(path, 'utf8')).toBe('c\n');
  });

  it("is the API's destination when LOG_FILE is set, never a command's", () => {
    const path = tempFile();
    const config = {
      LOG_LEVEL: 'info',
      APP_VERSION: 't',
      LOG_FILE: path,
      LOG_FILE_MAX_MB: 1,
    } as const;
    createLogger(config, { service: 'cli' }).info('on stdout');
    expect(existsSync(path)).toBe(false);
    createLogger(config, { service: 'api' }).info({ email: 'a@b.co' }, 'in the file');
    const line = JSON.parse(readFileSync(path, 'utf8'));
    expect(line).toMatchObject({ msg: 'in the file', service: 'api', email: '[Redacted]' });
  });
});
