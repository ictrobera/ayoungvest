import { EventEmitter } from 'node:events';

import { describe, expect, it } from 'vitest';

import {
  checkConnectionString,
  checkPassphrase,
  checkPassword,
  checkPoolerTemplate,
  withPassword,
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
  it('accepts the session pooler template and refuses a password or a filled-in URL', () => {
    expect(checkPoolerTemplate(`  ${TEMPLATE}  `)).toBeNull();
    const password = 'Xy7#kq!2';
    const asPassword = checkPoolerTemplate(password);
    expect(asPassword).toMatch(/looks like a password/);
    expect(asPassword).not.toContain(password);
    const filled = checkPoolerTemplate(TEMPLATE.replace('[YOUR-PASSWORD]', password));
    expect(filled).toMatch(/already has a password/);
    expect(filled).not.toContain(password);
    expect(checkPoolerTemplate(TEMPLATE.replace(':5432/', ':6543/'))).toMatch(/Session pooler/);
    expect(checkPoolerTemplate(TEMPLATE.replace('.pooler.supabase.com', '.example.com'))).toMatch(
      /pooler address/,
    );
  });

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

  it('percent-encodes any password into the template', () => {
    const password = "p@ss:w/rd?#%&=+ !'()*äሀ";
    const url = new URL(withPassword(TEMPLATE, password));
    expect(decodeURIComponent(url.password)).toBe(password);
    expect(url.port).toBe('5432');
    expect(url.searchParams.get('sslmode')).toBe('require');
  });
});
