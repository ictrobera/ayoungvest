#!/usr/bin/env node
// Read-only production smoke check (PP1.14-S00b, D-592; docs/runbooks/production-services.md §5).
// Uses only public URLs and public DNS: no account, no secret, nothing written. The founder's
// browser steps (upload, download, email, Sentry test event) are in the runbook.
//
//   node tools/ops/smoke-production.mjs --api https://ayoungvest-api.onrender.com \
//     --web https://<domain> --domain <domain> --mail-domain <sending domain> \
//     --files https://<public files domain> [--file-url <a public image URL>] [--version <sha>]
// On Yegara (PP1.14-Y5) the web, the API and the files share one origin: --api, --web and
// --files are all https://<domain>. Its mail records are cPanel's (PP1.14-Y10, D-683):
// --mail-dns cpanel looks for SPF on the domain itself and DKIM at default._domainkey; and
// --sign-up closed checks that the API takes no new accounts before legal v1 (an empty POST,
// refused before anything is read):
//
//   node tools/ops/smoke-production.mjs --api https://<site> --web https://<site> \
//     --files https://<site> --domain <mail domain> --mail-domain <mail domain> \
//     --mail-dns cpanel --sign-up closed [--version <sha>]

import { parseArgs } from 'node:util';

const DOH = 'https://cloudflare-dns.com/dns-query';

async function getJson(fetchImpl, url) {
  const res = await fetchImpl(url, { headers: { accept: 'application/json' } });
  return { status: res.status, body: await res.json().catch(() => null) };
}

/** TXT records of a name over DNS-over-HTTPS, quotes removed and split strings joined. */
export async function txt(fetchImpl, name) {
  const url = `${DOH}?name=${encodeURIComponent(name)}&type=TXT`;
  const res = await fetchImpl(url, { headers: { accept: 'application/dns-json' } });
  const body = await res.json();
  return (body.Answer ?? [])
    .filter((a) => a.type === 16)
    .map((a) => a.data.replace(/"\s*"/g, '').replace(/^"|"$/g, ''));
}

/** Each check returns [name, ok, detail]; no check throws. */
export async function runChecks(opts, fetchImpl = fetch) {
  const checks = [];
  const add = async (name, fn) => {
    try {
      const [ok, detail] = await fn();
      checks.push([name, ok, detail]);
    } catch (error) {
      checks.push([name, false, error instanceof Error ? error.message : String(error)]);
    }
  };
  const health = (base) => async () => {
    const { status, body } = await getJson(fetchImpl, `${base}/api/v1/health`);
    const d = body?.data;
    const ok = status === 200 && d?.checks?.db === 'ok';
    const versionOk = !opts.version || d?.version === opts.version;
    return [ok && versionOk, `HTTP ${status}, version ${d?.version ?? '?'}`];
  };
  await add('API health (db, version)', health(opts.api));
  if (opts.web) await add('Web relay to the API', health(opts.web));
  // The web's security headers (PP1.14-S02, D-595): on a static page (`_headers`) and on a
  // Function response (the middleware), without Pages' `Access-Control-Allow-Origin: *` (A7-F1,
  // D-632); and the public files domain in the policy's img-src.
  const policyOf = (res) =>
    res.headers.get('content-security-policy') ??
    res.headers.get('content-security-policy-report-only') ??
    '';
  if (opts.web) {
    for (const [label, path] of [
      ['Web security headers (static page)', '/'],
      ['Security headers (robots.txt)', '/robots.txt'],
    ]) {
      await add(label, async () => {
        const res = await fetchImpl(`${opts.web}${path}`);
        const csp = policyOf(res);
        const ok =
          csp.includes("frame-ancestors 'none'") &&
          res.headers.get('x-content-type-options') === 'nosniff';
        const anyOrigin = res.headers.get('access-control-allow-origin') === '*';
        const mode = res.headers.has('content-security-policy') ? 'enforced' : 'report-only';
        if (!ok) return [false, 'CSP or nosniff missing'];
        return anyOrigin ? [false, 'Access-Control-Allow-Origin: *'] : [true, `CSP ${mode}`];
      });
    }
    // A link preview for an id that doesn't exist: the app's page under the web's policy, never
    // indexed (Pages' edge, or the API on Yegara, PP1.14-Y5, D-666).
    await add('Link preview page (web headers, noindex)', async () => {
      const res = await fetchImpl(`${opts.web}/u/00000000-0000-4000-8000-000000000000`);
      const ok =
        res.status === 200 &&
        policyOf(res).includes('script-src') &&
        res.headers.get('x-robots-tag') === 'noindex';
      return [ok, `HTTP ${res.status}, x-robots-tag ${res.headers.get('x-robots-tag')}`];
    });
    // Yegara: the web and the API on one origin (D-666); hashed files cached for a year.
    if (new URL(opts.web).origin === new URL(opts.api).origin) {
      await add('Hashed assets cached for a year', async () => {
        const html = await (await fetchImpl(`${opts.web}/`)).text();
        const asset = /src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1];
        if (!asset) return [false, 'no /assets/ script in the page'];
        const cache = (await fetchImpl(`${opts.web}${asset}`)).headers.get('cache-control') ?? '';
        return [cache.includes('immutable'), cache || 'no Cache-Control'];
      });
    }
    if (opts.files) {
      await add('Files domain allowed in the web CSP', async () => {
        const origin = new URL(opts.files).origin;
        // Files on the site's own origin (Yegara, D-668) are covered by 'self'.
        const source = origin === new URL(opts.web).origin ? "'self'" : origin;
        const csp = policyOf(await fetchImpl(`${opts.web}/`));
        const imgSrc = csp.split(';').find((d) => d.trim().startsWith('img-src')) ?? '';
        return [imgSrc.split(' ').includes(source), imgSrc.trim() || 'no img-src'];
      });
    }
  }
  if (opts.files) {
    await add('Public files domain over HTTPS', async () => {
      const url = new URL(opts.files);
      if (url.protocol !== 'https:') return [false, 'not https'];
      if (url.hostname.endsWith('.r2.dev')) return [false, 'r2.dev is for development only'];
      const res = await fetchImpl(url, { method: 'HEAD' });
      return [res.status < 500, `HTTP ${res.status}`];
    });
  } else checks.push(['Public files domain over HTTPS', false, '--files not given']);
  if (opts['file-url']) {
    await add('A public image is served', async () => {
      const res = await fetchImpl(opts['file-url'], { method: 'HEAD' });
      const type = res.headers.get('content-type') ?? '';
      return [res.status === 200 && type.startsWith('image/'), `HTTP ${res.status}, ${type}`];
    });
  }
  // Sign-up closed until legal v1 (A3, D-683): 404 before validation, so the empty body never
  // matters; an open route answers 400 to it (and creates nothing either).
  if (opts['sign-up']) {
    await add(`Sign-up ${opts['sign-up']}`, async () => {
      const res = await fetchImpl(`${opts.api}/api/v1/auth/sign-up`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      const expected = opts['sign-up'] === 'closed' ? 404 : 400;
      return [res.status === expected, `HTTP ${res.status}`];
    });
  }
  const dns = (name, label, test) =>
    add(label, async () => {
      const records = await txt(fetchImpl, name);
      const hit = records.find(test);
      return [Boolean(hit), hit ? `${name}: ${hit.slice(0, 60)}` : `${name}: none`];
    });
  if (opts.domain) {
    await dns(`_dmarc.${opts.domain}`, 'DMARC record', (r) => r.startsWith('v=DMARC1'));
  } else checks.push(['DMARC record', false, '--domain not given']);
  if (opts['mail-domain']) {
    const mail = opts['mail-domain'];
    // The names Resend showed when the domain was added (runbook step 1) are its defaults;
    // cPanel's Email Deliverability puts SPF on the domain and DKIM under `default` (D-683).
    const cpanel = opts['mail-dns'] === 'cpanel';
    const spfName = opts['spf-name'] ?? (cpanel ? mail : `send.${mail}`);
    const dkimName = opts['dkim-name'] ?? `${cpanel ? 'default' : 'resend'}._domainkey.${mail}`;
    await dns(spfName, 'SPF record', (r) => r.startsWith('v=spf1'));
    await dns(dkimName, 'DKIM record', (r) => r.includes('p='));
  } else checks.push(['SPF and DKIM records', false, '--mail-domain not given']);
  return checks;
}

async function main() {
  const { values } = parseArgs({
    options: Object.fromEntries(
      [
        'api',
        'web',
        'domain',
        'mail-domain',
        'files',
        'file-url',
        'version',
        'spf-name',
        'dkim-name',
        'mail-dns',
        'sign-up',
      ].map((name) => [name, { type: 'string' }]),
    ),
  });
  if (!values.api) {
    console.error('Usage: see the header of tools/ops/smoke-production.mjs (--api is required).');
    process.exit(2);
  }
  const checks = await runChecks(values);
  for (const [name, ok, detail] of checks)
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  (${detail})`);
  const failed = checks.filter(([, ok]) => !ok).length;
  console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.');
  process.exit(failed ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
