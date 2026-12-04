import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runChecks, txt } from './smoke-production.mjs';

// The production smoke check (PP1.14-S00b, D-592), against a fake fetch: nothing leaves the machine.

const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
const dnsAnswer = (...data) => json(200, { Answer: data.map((d) => ({ type: 16, data: d })) });

function fakeFetch(routes) {
  return async (input) => {
    const url = String(input);
    for (const [match, respond] of routes) if (url.includes(match)) return respond();
    return json(404, {});
  };
}

const healthy = (version = 'abc123') =>
  json(200, { data: { status: 'ok', version, checks: { db: 'ok', redis: 'ok' } } });

const full = {
  api: 'https://api.test',
  web: 'https://web.test',
  domain: 'example.org',
  'mail-domain': 'mail.example.org',
  files: 'https://files.example.org',
};

const allGood = () =>
  fakeFetch([
    ['api.test/api/v1/health', () => healthy()],
    ['web.test/api/v1/health', () => healthy()],
    ['files.example.org', () => new Response(null, { status: 404 })],
    ['_dmarc.example.org', () => dnsAnswer('"v=DMARC1; p=none; rua=mailto:x@example.org"')],
    ['send.mail.example.org', () => dnsAnswer('"v=spf1 include:amazonses.com ~all"')],
    ['resend._domainkey.mail.example.org', () => dnsAnswer('"p=MIGf" "MA0GCSq"')],
  ]);

describe('smoke-production', () => {
  it('passes when every service answers', async () => {
    const checks = await runChecks(full, allGood());
    assert.deepEqual(
      checks.filter(([, ok]) => !ok),
      [],
    );
  });

  it('fails a database or Redis that is down, and a different version', async () => {
    const down = fakeFetch([
      [
        'api.test',
        () => json(503, { data: { version: 'abc123', checks: { db: 'down', redis: 'ok' } } }),
      ],
    ]);
    const [api] = await runChecks({ api: 'https://api.test' }, down);
    assert.equal(api[1], false);
    const [versioned] = await runChecks({ api: 'https://api.test', version: 'def456' }, allGood());
    assert.equal(versioned[1], false);
  });

  it("fails today's setup: no domain, no files domain, no mail records", async () => {
    const checks = await runChecks({ api: 'https://api.test' }, allGood());
    assert.deepEqual(
      checks.map(([name, ok]) => [name, ok]),
      [
        ['API health (db, redis, version)', true],
        ['Public files domain over HTTPS', false],
        ['DMARC record', false],
        ['SPF and DKIM records', false],
      ],
    );
  });

  it('refuses an r2.dev or http files address', async () => {
    for (const files of ['https://pub-1.r2.dev', 'http://files.example.org']) {
      const checks = await runChecks({ ...full, files }, allGood());
      assert.equal(checks.find(([name]) => name.startsWith('Public files'))[1], false);
    }
  });

  it('joins split TXT strings and ignores other record types', async () => {
    const fetchImpl = async () =>
      json(200, {
        Answer: [
          { type: 5, data: 'cname.' },
          { type: 16, data: '"v=spf1 " "~all"' },
        ],
      });
    assert.deepEqual(await txt(fetchImpl, 'x.example.org'), ['v=spf1 ~all']);
  });

  it('never throws: a network error is a failed check', async () => {
    const checks = await runChecks({ api: 'https://api.test' }, async () => {
      throw new Error('ECONNREFUSED');
    });
    assert.deepEqual(checks[0], ['API health (db, redis, version)', false, 'ECONNREFUSED']);
  });
});
