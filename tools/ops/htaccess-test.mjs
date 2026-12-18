#!/usr/bin/env node
// Tries the built public_html/.htaccess on Apache httpd in Docker (PP1.14-Y5, D-666), the nearest
// free stand-in for Yegara's LiteSpeed, which reads the same rules. The layout copies cPanel's:
// the site in the document root, the API's application URL as an `api/` folder with its own
// .htaccess; here that folder relays to a local API instead of Passenger. Two modes, since
// Passenger may hand the app either address after a rewrite: `rewritten` (the API sees
// /api/v1/web/...) and `original` (the API sees /u/<id>, served by its site aliases).
//
//   npm run build -w @ayoungvest/shared && npm run build -w @ayoungvest/web
//   node tools/ops/htaccess-test.mjs [--keep]
//
// Needs Docker, the local database (npm run infra:up) and apps/api/.env. Ports 8089 and 3100.
// What it can't show: LiteSpeed's own reading of these rules and how Passenger passes the address.

import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

const IMAGE =
  'httpd:2.4.66@sha256:89a0b59e6d7285f00fc8df952a1579c31eb035cbdccb96690051e8bb6432cbea';
const SITE_PORT = 8089;
const API_PORT = 3100;
const SITE = `http://127.0.0.1:${SITE_PORT}`;
const API = `http://127.0.0.1:${API_PORT}`;
const ROOT = resolve(import.meta.dirname, '../..');
const DIST = join(ROOT, 'apps/web/dist');
const UUID = '0b8e7a52-2f7e-4b7d-9a39-2b1f4d3c6e01';

const httpdConf = `ServerRoot "/usr/local/apache2"
Listen ${SITE_PORT}
LoadModule mpm_event_module modules/mod_mpm_event.so
LoadModule authz_core_module modules/mod_authz_core.so
LoadModule unixd_module modules/mod_unixd.so
LoadModule dir_module modules/mod_dir.so
LoadModule mime_module modules/mod_mime.so
LoadModule log_config_module modules/mod_log_config.so
LoadModule rewrite_module modules/mod_rewrite.so
LoadModule headers_module modules/mod_headers.so
LoadModule setenvif_module modules/mod_setenvif.so
LoadModule proxy_module modules/mod_proxy.so
LoadModule proxy_http_module modules/mod_proxy_http.so
User www-data
Group www-data
ServerName localhost
ErrorLog /proc/self/fd/2
LogLevel warn
TypesConfig conf/mime.types
DocumentRoot "/site"
<Directory "/site">
  AllowOverride All
  Require all granted
</Directory>
`;

/** The `api/` folder's .htaccess: cPanel puts Passenger's lines here; we relay to the local API. */
const apiHtaccess = (mode) =>
  mode === 'original'
    ? [
        'RewriteEngine On',
        'RewriteCond %{ENV:REDIRECT_URL} ^(/.+)$',
        `RewriteRule ^ ${API}%1 [P,L]`,
        `RewriteRule ^(.*)$ ${API}/api/$1 [P,L]`,
        '',
      ].join('\n')
    : ['RewriteEngine On', `RewriteRule ^(.*)$ ${API}/api/$1 [P,L]`, ''].join('\n');

const results = [];
const check = (name, ok, detail = '') => results.push([name, ok, detail]);

async function get(path, headers = {}) {
  const res = await fetch(`${SITE}${path}`, { headers, redirect: 'manual' });
  return { res, body: await res.text() };
}

const webCsp = (res) => res.headers.get('content-security-policy-report-only') ?? '';
const apiCsp = (res) => res.headers.get('content-security-policy') ?? '';

async function checks(mode) {
  const tag = `[${mode}]`;
  const root = await get('/');
  check(
    `${tag} / for a visitor is the landing page with the web headers`,
    root.res.status === 200 &&
      root.body.includes('data-prerendered="landing"') &&
      webCsp(root.res).includes("frame-ancestors 'none'") &&
      root.res.headers.get('cache-control') === 'no-cache' &&
      (root.res.headers.get('vary') ?? '').includes('Cookie'),
    `${root.res.status}, vary ${root.res.headers.get('vary')}`,
  );
  const member = await get('/', { cookie: 'theme=dark; av_sid=abc' });
  check(
    `${tag} / for a member is the plain app`,
    member.res.status === 200 &&
      !member.body.includes('data-prerendered') &&
      member.body.includes('<div id="root"></div>'),
  );
  const page = await get('/settings/account');
  check(
    `${tag} an app path without a file is index.html`,
    page.res.status === 200 && page.body.includes('<div id="root"></div>') && !!webCsp(page.res),
  );
  const app = await get('/projects/new');
  check(`${tag} /projects/new stays the app's`, app.body.includes('<div id="root"></div>'));
  const asset = /src="(\/assets\/[^"]+\.js)"/.exec(root.body)?.[1];
  const hashed = asset ? await get(asset) : null;
  check(
    `${tag} hashed assets cached for a year`,
    hashed?.res.status === 200 &&
      hashed.res.headers.get('cache-control') === 'public, max-age=31536000, immutable',
    asset ?? 'no asset in the page',
  );
  const missing = await get('/assets/index-missing.js');
  check(`${tag} a missing hashed file is a 404`, missing.res.status === 404);
  const sw = await get('/sw.js');
  check(
    `${tag} the service worker revalidates`,
    sw.res.headers.get('cache-control') === 'no-cache',
  );
  for (const path of ['/_headers', '/web-headers.json', '/prerender/landing.html']) {
    const res = await get(path);
    check(`${tag} ${path} is not served`, res.res.status === 404, String(res.res.status));
  }
  const health = await get('/api/v1/health');
  check(
    `${tag} /api reaches the API with only its own headers`,
    health.res.status === 200 &&
      health.body.includes('"status"') &&
      apiCsp(health.res).includes("default-src 'none'") &&
      !webCsp(health.res),
    `${health.res.status}`,
  );
  const robots = await get('/robots.txt');
  check(
    `${tag} robots.txt from the API, the sitemap on the site's origin`,
    robots.res.status === 200 && robots.body.includes(`Sitemap: ${SITE}/sitemap.xml`),
    `${robots.res.status}`,
  );
  for (const path of ['/sitemap.xml', '/sitemap-profiles.xml', '/sitemap-opportunities.xml']) {
    const res = await get(path);
    check(
      `${tag} ${path} from the API`,
      res.res.status === 200 && res.body.includes('<?xml'),
      String(res.res.status),
    );
  }
  for (const kind of ['u', 'projects', 'opportunities']) {
    const res = await get(`/${kind}/${UUID}`);
    check(
      `${tag} /${kind}/<id> is the app with the generic tags and noindex, under the web's CSP`,
      res.res.status === 200 &&
        res.body.includes('<div id="root"></div>') &&
        res.res.headers.get('x-robots-tag') === 'noindex' &&
        webCsp(res.res).includes('script-src') &&
        !apiCsp(res.res),
      `${res.res.status}`,
    );
  }
}

function docker(args, opts = {}) {
  const run = spawnSync('docker', args, { encoding: 'utf8', ...opts });
  if (run.status !== 0) throw new Error(`docker ${args[0]} failed: ${run.stderr.trim()}`);
  return run.stdout.trim();
}

async function waitFor(url, what) {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // not up yet
    }
    await sleep(500);
  }
  throw new Error(`${what} did not start (${url})`);
}

async function main() {
  const { values } = parseArgs({ options: { keep: { type: 'boolean' } } });
  const work = mkdtempSync(join(tmpdir(), 'av-htaccess-'));
  const site = join(work, 'site');
  cpSync(DIST, site, { recursive: true });
  mkdirSync(join(site, 'api'));
  writeFileSync(join(work, 'httpd.conf'), httpdConf);

  const api = spawn(
    process.execPath,
    ['--env-file-if-exists=.env', '--import', 'tsx', '--conditions=development', 'src/main.ts'],
    {
      cwd: join(ROOT, 'apps/api'),
      env: {
        ...process.env,
        PORT: String(API_PORT),
        APP_ORIGIN: SITE,
        API_ORIGIN: SITE,
        WEB_DIST_DIR: site,
        TRUST_PROXY: '1',
        JOB_TICK: 'off',
        LOG_LEVEL: 'warn',
      },
      stdio: ['ignore', 'inherit', 'inherit'],
    },
  );
  let container = null;
  try {
    await waitFor(`${API}/api/v1/health/live`, 'the API');
    for (const mode of ['rewritten', 'original']) {
      writeFileSync(join(site, 'api/.htaccess'), apiHtaccess(mode));
      container = docker([
        'run',
        '--rm',
        '-d',
        '--network',
        'host',
        '-v',
        `${site}:/site:ro`,
        '-v',
        `${join(work, 'httpd.conf')}:/usr/local/apache2/conf/httpd.conf:ro`,
        IMAGE,
      ]);
      await waitFor(`${SITE}/index.html`, 'Apache');
      await checks(mode);
      docker(['stop', '-t', '1', container]);
      container = null;
    }
  } finally {
    if (container) docker(['stop', '-t', '1', container]);
    api.kill('SIGTERM');
    if (!values.keep) rmSync(work, { recursive: true, force: true });
  }
  for (const [name, ok, detail] of results) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  }
  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed.`);
  process.exitCode = failed > 0 ? 1 : 0;
}

await main();
