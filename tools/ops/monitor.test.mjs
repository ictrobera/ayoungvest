import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import { checksFrom, heartbeat, runChecks } from '../../ops/monitor/worker.js';

// R3 (D-617): the uptime and backup monitor. fetch is replaced: the checked addresses answer as
// each test says, and Telegram's sendMessage is recorded.

const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 11, 8, 10, 0); // a Tuesday, 10:00 UTC

function kv() {
  const data = new Map();
  return {
    data,
    async get(key, type) {
      const value = data.get(key);
      return value === undefined ? null : type === 'json' ? JSON.parse(value) : value;
    },
    async put(key, value) {
      data.set(key, value);
    },
  };
}

let status; // address → HTTP status, or 'throw'
let sent; // Telegram messages
let telegramOk;
beforeEach(() => {
  status = {};
  sent = [];
  telegramOk = true;
  mock.method(globalThis, 'fetch', async (url, init) => {
    if (String(url).startsWith('https://api.telegram.org/')) {
      sent.push(JSON.parse(init.body).text);
      return new Response('{}', { status: telegramOk ? 200 : 500 });
    }
    const answer = status[url] ?? 200;
    if (answer === 'throw') throw new TypeError('network');
    return new Response('x', { status: answer });
  });
});
afterEach(() => mock.restoreAll());

const env = (over = {}) => ({
  STATE: kv(),
  TELEGRAM_BOT_TOKEN: 't',
  TELEGRAM_CHAT_ID: 'c',
  HEARTBEAT_KEY: 'k'.repeat(32),
  CHECK_URLS: 'api=https://api.test/health,web=https://web.test/',
  ...over,
});

describe('monitor', () => {
  it('alerts once after two failures in a row, and once when it is back', async () => {
    const e = env();
    status['https://api.test/health'] = 503;
    await runChecks(e, T0);
    assert.deepEqual(sent, []);
    await runChecks(e, T0 + 5 * 60_000);
    assert.deepEqual(sent, ['DOWN: api (https://api.test/health): HTTP 503.']);
    status['https://api.test/health'] = 'throw';
    await runChecks(e, T0 + 10 * 60_000);
    assert.equal(sent.length, 1);
    status['https://api.test/health'] = 200;
    await runChecks(e, T0 + 15 * 60_000);
    assert.deepEqual(sent.slice(1), ['UP again: api (https://api.test/health).']);
  });

  it('does not alert on one failure between successes', async () => {
    const e = env();
    status['https://web.test/'] = 'throw';
    await runChecks(e, T0);
    status['https://web.test/'] = 200;
    await runChecks(e, T0 + 5 * 60_000);
    status['https://web.test/'] = 'throw';
    await runChecks(e, T0 + 10 * 60_000);
    assert.deepEqual(sent, []);
  });

  it('sends an alert again next round when Telegram refused it', async () => {
    const e = env();
    status['https://api.test/health'] = 503;
    telegramOk = false;
    await runChecks(e, T0);
    await runChecks(e, T0 + 5 * 60_000);
    telegramOk = true;
    await runChecks(e, T0 + 10 * 60_000);
    assert.equal(sent.length, 2);
    await runChecks(e, T0 + 15 * 60_000);
    assert.equal(sent.length, 2);
  });

  it('alerts when no good backup arrived for 24 hours, and when one arrives', async () => {
    const e = env();
    await runChecks(e, T0);
    await runChecks(e, T0 + 24 * HOUR);
    assert.deepEqual(sent, []);
    await runChecks(e, T0 + 25 * HOUR);
    assert.match(sent[0], /^BACKUP: no good backup for 25 hours/);
    await runChecks(e, T0 + 26 * HOUR);
    assert.equal(sent.length, 1);
    const ok = await heartbeat(
      new Request(`https://m.test/heartbeat/backup?key=${'k'.repeat(32)}`),
      e,
      T0 + 26 * HOUR,
    );
    assert.equal(ok.status, 204);
    await runChecks(e, T0 + 26 * HOUR + 5 * 60_000);
    assert.equal(sent[1], 'BACKUP OK again: a good backup arrived.');
  });

  it('refuses a heartbeat without the key, and other paths', async () => {
    const e = env();
    const call = (path) => heartbeat(new Request(`https://m.test${path}`), e, T0);
    assert.equal((await call('/heartbeat/backup')).status, 403);
    assert.equal((await call(`/heartbeat/backup?key=${'k'.repeat(31)}x`)).status, 403);
    assert.equal((await call('/')).status, 404);
    assert.equal(e.STATE.data.has('backupAt'), false);
    assert.equal(
      (
        await heartbeat(
          new Request('https://m.test/heartbeat/backup?key=x'),
          env({ HEARTBEAT_KEY: '' }),
          T0,
        )
      ).status,
      403,
    );
  });

  it('says it is running on Monday at 06:00 UTC', async () => {
    const e = env();
    await e.STATE.put('backupAt', String(Date.UTC(2026, 11, 7, 2, 0)));
    status['https://web.test/'] = 503;
    await runChecks(e, Date.UTC(2026, 11, 7, 6, 0)); // Monday
    assert.deepEqual(sent, ['Monitor running. Last good backup 4 hours ago. Failing now: web.']);
    await runChecks(e, Date.UTC(2026, 11, 7, 6, 5));
    assert.equal(sent.length, 2); // only the DOWN alert, not a second weekly message
    assert.match(sent[1], /^DOWN: web/);
  });

  it("keeps the backup's name and size, and on Mondays reminds of the weekly copy", async () => {
    const e = env({ BACKUP_DOWNLOAD_URL: 'https://example.test/cpanel' });
    const key = 'k'.repeat(32);
    const call = (query) =>
      heartbeat(
        new Request(`https://m.test/heartbeat/backup?key=${key}${query}`, { method: 'POST' }),
        e,
        Date.UTC(2026, 11, 7, 3, 0),
      );
    assert.equal((await call('&name=../../etc&bytes=5')).status, 204);
    assert.equal(e.STATE.data.has('backupInfo'), false);
    assert.equal((await call('&name=ayoungvest-2026-12-07T0015Z&bytes=12345678')).status, 204);
    await runChecks(e, Date.UTC(2026, 11, 7, 6, 0));
    assert.deepEqual(sent, [
      'Monitor running. Last good backup 3 hours ago. All addresses answer.\n' +
        'Weekly copy (Robera): download both files of ayoungvest-2026-12-07T0015Z (12.3 MB) ' +
        'from ayoungvest-backups: https://example.test/cpanel',
    ]);
  });

  it('reads CHECK_URLS, keeping only https addresses', () => {
    assert.deepEqual(
      checksFrom({ CHECK_URLS: 'api=https://a.test/h?x=1, bad=http://b.test,=https://c.test' }),
      {
        api: 'https://a.test/h?x=1',
      },
    );
    assert.equal(Object.keys(checksFrom({})).length, 3);
  });
});
