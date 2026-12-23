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
  json(200, { data: { status: 'ok', version, checks: { db: 'ok' } } });

const full = {
  api: 'https://api.test',
  web: 'https://web.test',
  domain: 'example.org',
  'mail-domain': 'mail.example.org',
  files: 'https://files.example.org',
};

const CSP =
  "default-src 'self'; script-src 'self'; img-src 'self' data: blob: https://files.example.org; frame-ancestors 'none'";
const page = (csp = CSP, extra = {}, body = '<html></html>') =>
  new Response(body, {
    headers: {
      'content-security-policy-report-only': csp,
      'x-content-type-options': 'nosniff',
      ...extra,
    },
  });
const preview = (csp = CSP) => page(csp, { 'x-robots-tag': 'noindex' });

const allGood = () =>
  fakeFetch([
    ['web.test/robots.txt', () => page()],
    ['web.test/api/v1/health', () => healthy()],
    ['web.test/u/', () => preview()],
    ['https://web.test/', () => page()],
    ['api.test/api/v1/health', () => healthy()],
    ['files.example.org', () => new Response(null, { status: 404 })],
    ['_dmarc.example.org', () => dnsAnswer('"v=DMARC1; p=none; rua=mailto:x@example.org"')],
    ['default._domainkey.mail.example.org', () => dnsAnswer('"p=MIGf" "MA0GCSq"')],
    ['name=mail.example.org', () => dnsAnswer('"v=spf1 ip4:192.0.2.1 -all"')],
  ]);

describe('smoke-production', () => {
  it('passes when every service answers', async () => {
    const checks = await runChecks(full, allGood());
    assert.deepEqual(
      checks.filter(([, ok]) => !ok),
      [],
    );
  });

  it('fails a database that is down, and a different version', async () => {
    const down = fakeFetch([
      ['api.test', () => json(503, { data: { version: 'abc123', checks: { db: 'down' } } })],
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
        ['API health (db, version)', true],
        ['Public files domain over HTTPS', false],
        ['DMARC record', false],
        ['SPF and DKIM records', false],
      ],
    );
  });

  it('refuses an http files address', async () => {
    const checks = await runChecks({ ...full, files: 'http://files.example.org' }, allGood());
    assert.equal(checks.find(([name]) => name.startsWith('Public files'))[1], false);
  });

  it('takes the full commit or its first 7 or more characters as the version (Y11)', async () => {
    const at = (version) =>
      runChecks(
        { api: 'https://api.test', version },
        fakeFetch([['api.test', () => healthy('72e35f3093ec')]]),
      );
    assert.equal((await at('72e35f3093ec'))[0][1], true);
    assert.equal((await at('72e35f3'))[0][1], true);
    assert.equal((await at('72e35'))[0][1], false);
    assert.equal((await at('72e35f4'))[0][1], false);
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
    assert.deepEqual(checks[0], ['API health (db, version)', false, 'ECONNREFUSED']);
  });

  it('fails when the web sends no policy, or its img-src lacks the files domain (PP1.14-S02)', async () => {
    const bare = fakeFetch([
      ['web.test/api/v1/health', () => healthy()],
      ['https://web.test/', () => new Response('<html></html>')],
    ]);
    const noHeaders = await runChecks({ api: 'https://api.test', web: 'https://web.test' }, bare);
    assert.deepEqual(
      noHeaders.filter(([name]) => /security headers|Link preview/i.test(name)).map(([, ok]) => ok),
      [false, false, false],
    );
    const noFiles = fakeFetch([
      ['web.test/api/v1/health', () => healthy()],
      ['https://web.test/', () => page("img-src 'self'; frame-ancestors 'none'")],
      ['files.example.org', () => new Response(null, { status: 404 })],
    ]);
    const checks = await runChecks(
      { api: 'https://api.test', web: 'https://web.test', files: 'https://files.example.org' },
      noFiles,
    );
    const [, ok, detail] = checks.find(([name]) => name === 'Files domain allowed in the web CSP');
    assert.equal(ok, false);
    assert.match(detail, /img-src 'self'/);
  });

  it('fails when the web sends Access-Control-Allow-Origin: * (A7-F1, D-632)', async () => {
    const open = () => {
      const res = page();
      res.headers.set('access-control-allow-origin', '*');
      return res;
    };
    const anyOrigin = fakeFetch([
      ['web.test/api/v1/health', () => healthy()],
      ['web.test/robots.txt', () => page()],
      ['https://web.test/', open],
    ]);
    const checks = await runChecks({ api: 'https://api.test', web: 'https://web.test' }, anyOrigin);
    const web = checks.filter(([name]) => /security headers/i.test(name));
    assert.deepEqual(web, [
      ['Web security headers (static page)', false, 'Access-Control-Allow-Origin: *'],
      ['Security headers (robots.txt)', true, 'CSP report-only'],
    ]);
  });

  it("Yegara: one origin, files under 'self', hashed assets cached a year (PP1.14-Y5)", async () => {
    const site = 'https://site.test';
    const csp =
      "default-src 'self'; script-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'";
    const html = '<script type="module" src="/assets/index-abc.js"></script>';
    const routes = (cache) =>
      fakeFetch([
        ['site.test/api/v1/health', () => healthy()],
        ['site.test/robots.txt', () => page(csp)],
        ['site.test/u/', () => preview(csp)],
        ['site.test/assets/', () => new Response('', { headers: { 'cache-control': cache } })],
        ['https://site.test/', () => page(csp, {}, html)],
      ]);
    const opts = { api: site, web: site, files: site };
    const good = await runChecks(opts, routes('public, max-age=31536000, immutable'));
    for (const name of [
      'Link preview page (web headers, noindex)',
      'Hashed assets cached for a year',
      'Files domain allowed in the web CSP',
      'Public files domain over HTTPS',
    ]) {
      assert.equal(good.find(([n]) => n === name)?.[1], true, name);
    }
    const stale = await runChecks(opts, routes('no-cache'));
    assert.equal(stale.find(([n]) => n === 'Hashed assets cached for a year')[1], false);
  });

  it('Yegara: cPanel mail records and sign-up closed (PP1.14-Y10, D-683)', async () => {
    const site = 'https://site.test';
    const routes = (signUpStatus) =>
      fakeFetch([
        ['site.test/api/v1/health', () => healthy()],
        ['site.test/api/v1/auth/sign-up', () => json(signUpStatus, {})],
        ['name=_dmarc.example.org', () => dnsAnswer('"v=DMARC1; p=none;"')],
        ['name=default._domainkey.example.org', () => dnsAnswer('"v=DKIM1; k=rsa; p=MIIB"')],
        ['name=example.org', () => dnsAnswer('"v=spf1 ip4:192.0.2.1 -all"')],
      ]);
    const opts = {
      api: site,
      domain: 'example.org',
      'mail-domain': 'example.org',
      'mail-dns': 'cpanel',
      'sign-up': 'closed',
    };
    const closed = await runChecks(opts, routes(404));
    for (const name of ['Sign-up closed', 'DMARC record', 'SPF record', 'DKIM record']) {
      assert.equal(closed.find(([n]) => n === name)?.[1], true, name);
    }
    const open = await runChecks(opts, routes(400));
    assert.deepEqual(
      open.find(([n]) => n === 'Sign-up closed'),
      ['Sign-up closed', false, 'HTTP 400'],
    );
  });
});
