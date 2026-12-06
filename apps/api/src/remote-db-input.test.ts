import { EventEmitter } from 'node:events';

import { describe, expect, it } from 'vitest';

import {
  APP_LOGIN,
  checkConnectionString,
  checkPassphrase,
  checkPassword,
  describeLogin,
  loginsFor,
  OWNER_LOGIN,
  poolerUrl,
  SSL,
  // @ts-expect-error -- plain .mjs script without type declarations
} from '../scripts/db-url.mjs';
// @ts-expect-error -- plain .mjs script without type declarations
import { createLineReader } from '../scripts/terminal-input.mjs';

// The database helper's prompts (D-389): pastes from Windows Terminal must never answer the wrong
// question, and nothing hidden may be echoed.

const TEMPLATE =
  'postgresql://postgres.abcdefghijklmnopqrst:[YOUR-PASSWORD]@aws-0-eu-central-1.pooler.supabase.com:5432/postgres';

function fakeTerminal() {
  const input = Object.assign(new EventEmitter(), {
    raw: false,
    setRawMode(on: boolean) {
      input.raw = on;
    },
    setEncoding() {},
    resume() {},
    pause() {},
  });
  const written: string[] = [];
  const output = { write: (text: string) => written.push(text) };
  let clock = 0;
  const reader = createLineReader({ input, output, now: () => clock });
  return {
    input,
    reader,
    shown: () => written.join(''),
    type: (text: string) => input.emit('data', text),
    wait: (ms: number) => {
      clock += ms;
    },
  };
}

describe('createLineReader', () => {
  it('ignores the extra line breaks Windows Terminal adds around a paste', async () => {
    const t = fakeTerminal();
    const first = t.reader.read('url: ');
    t.type('\r\n\r\n');
    t.type(`${TEMPLATE}\r\n`);
    expect(await first).toBe(TEMPLATE);
    t.wait(10);
    const second = t.reader.read('password: ');
    t.type('\n'); // the tail of the first paste, arriving late
    t.wait(1000);
    t.type('\r\n');
    t.type('s3cret!\r');
    expect(await second).toBe('s3cret!');
  });

  it('drops the rest of a multi-line paste instead of using it for the next question', async () => {
    const t = fakeTerminal();
    const first = t.reader.read('url: ');
    t.type(`${TEMPLATE}\r\nmy-password\r\n`);
    expect(await first).toBe(TEMPLATE);
    expect(t.reader.droppedExtraLines()).toBe(true);
    t.wait(1000);
    const second = t.reader.read('password: ');
    t.type('typed-later\r');
    expect(await second).toBe('typed-later');
  });

  it('shows nothing of a hidden answer, and keeps input that arrives with no question open', async () => {
    const t = fakeTerminal();
    t.type('early\r');
    const answer = t.reader.read('password: ');
    t.type('p@ss:wörd\x1b[D\x7fd\r');
    expect(await answer).toBe('p@ss:wörd');
    expect(t.shown()).toBe('password: \n');
    expect(t.shown()).not.toContain('early');
  });

  it('echoes visible answers and restores the terminal on close', async () => {
    const t = fakeTerminal();
    expect(t.input.raw).toBe(true);
    const answer = t.reader.read('Email: ', { echo: true });
    t.type('a@b.et\r');
    expect(await answer).toBe('a@b.et');
    expect(t.shown()).toBe('Email: a@b.et\n');
    t.reader.close();
    expect(t.input.raw).toBe(false);
    expect(t.reader.isClosed()).toBe(true);
  });

  it('ignores a bare Enter at a confirmation prompt and never shows what was pasted there', async () => {
    const t = fakeTerminal();
    const answer = t.reader.read('> ');
    t.type('\r'); // Enter by mistake: nothing happens
    t.type('\r\n');
    t.type('postgresql://app_user.x:secret@h:6543/postgres\r\n');
    expect(await answer).toContain('secret'); // the caller compares it with "done" and drops it
    expect(t.shown()).toBe('> \n');
  });
});

describe('prompt checks', () => {
  it('refuses a connection string at the password prompt', () => {
    expect(checkPassword('Xy7#kq!2')).toBeNull();
    expect(checkPassword(TEMPLATE)).toMatch(/connection string/);
    expect(checkPassword(TEMPLATE.replace('[YOUR-PASSWORD]', 'pw'))).not.toContain('pw@');
    expect(checkPassword('   ')).toMatch(/empty/);
  });

  it('checks passphrases and full connection strings', () => {
    expect(checkPassphrase('short')).toMatch(/16 characters/);
    expect(checkPassphrase('a-long-generated-passphrase')).toBeNull();
    expect(checkPassphrase(TEMPLATE)).toMatch(/connection string/);
    expect(checkConnectionString('postgresql://u:p@h:5432/db')).toBeNull();
    expect(checkConnectionString('hunter2-password')).not.toContain('hunter2');
  });

  it('[D-399] builds the owner URL from the fixed project settings, encoding any password', () => {
    const password = "p@ss:w/rd?#%&=+ !'()*äሀ";
    const url = new URL(poolerUrl(OWNER_LOGIN, password));
    expect(decodeURIComponent(url.password)).toBe(password);
    expect(decodeURIComponent(url.username)).toBe('postgres.tlchybqnkmvesftadhhx');
    expect(url.hostname).toBe('aws-1-eu-central-1.pooler.supabase.com');
    expect(url.port).toBe('5432');
    expect(url.pathname).toBe('/postgres');
    expect(url.searchParams.get('sslmode')).toBe('verify-full');
    expect(url.searchParams.has('pgbouncer')).toBe(false);
    // Prisma's migration engine doesn't know verify-full (it would fall back to "prefer").
    expect(new URL(poolerUrl(OWNER_LOGIN, 'x', SSL.prisma)).searchParams.get('sslmode')).toBe(
      'require',
    );
    expect(() => poolerUrl(OWNER_LOGIN, '')).toThrow(/empty/);
  });

  it('[D-399] the app URL uses app_user on the transaction pooler', () => {
    const url = new URL(poolerUrl(APP_LOGIN, 'x'));
    expect(decodeURIComponent(url.username)).toBe('app_user.tlchybqnkmvesftadhhx');
    expect(url.port).toBe('6543');
    expect(url.searchParams.get('pgbouncer')).toBe('true');
    expect(url.searchParams.get('sslmode')).toBe('verify-full');
  });

  it('[R3] builds the logins of another project (a restore target), and checks its ref and host', () => {
    const { owner, app } = loginsFor('abcdefghij0123456789');
    expect(decodeURIComponent(new URL(poolerUrl(owner, 'x')).username)).toBe(
      'postgres.abcdefghij0123456789',
    );
    expect(new URL(poolerUrl(app, 'x')).port).toBe('6543');
    const other = loginsFor('abcdefghij0123456789', 'aws-0-eu-west-2.pooler.supabase.com');
    expect(new URL(poolerUrl(other.owner, 'x')).hostname).toBe(
      'aws-0-eu-west-2.pooler.supabase.com',
    );
    expect(() => loginsFor('short')).toThrow(/20 letters/);
    expect(() => loginsFor('abcdefghij0123456789', 'evil.example.com')).toThrow(/pooler/);
  });

  it('[D-399] shows host, user and database to confirm, and no password', () => {
    expect(describeLogin(OWNER_LOGIN)).toEqual([
      '  host      aws-1-eu-central-1.pooler.supabase.com:5432',
      '  user      postgres.tlchybqnkmvesftadhhx',
      '  database  postgres',
    ]);
  });
});
