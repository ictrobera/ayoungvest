import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import express from 'express';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';

// @ts-expect-error -- a plain .mjs script without types
import { mysqlUrlFromParts, webAppEnv } from '../../../../scripts/start-webapp.mjs';
import { webDist } from '../infrastructure/web-dist.js';

import { siteFiles } from './site-files.js';

// PP1.14-Y8 (D-677): in a cPanel Web App the API serves the site's files the way
// public_html/.htaccess has LiteSpeed serve them (apps/web/edge/htaccess.ts).
const dir = mkdtempSync(join(tmpdir(), 'av-site-files-'));
const HEADERS = {
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy-Report-Only': "default-src 'self'",
};
mkdirSync(join(dir, 'assets'));
mkdirSync(join(dir, 'prerender'));
writeFileSync(join(dir, 'index.html'), '<p>app</p>');
writeFileSync(join(dir, 'landing.html'), '<p>landing</p>');
writeFileSync(join(dir, 'sw.js'), '// sw');
writeFileSync(join(dir, 'favicon.ico'), 'ico');
writeFileSync(join(dir, 'assets', 'app-abc123.js'), '// js');
writeFileSync(join(dir, 'prerender', 'landing.html'), 'inner');
writeFileSync(join(dir, '_headers'), '/*');
writeFileSync(join(dir, '.htaccess'), 'RewriteEngine On');
writeFileSync(join(dir, 'web-headers.json'), JSON.stringify(HEADERS));

const app = express();
app.use(siteFiles({ dir, dist: webDist(dir), sessionCookie: 'av_sid' }));
app.get('/api/v1/health/live', (_req, res) => res.json({ ok: true }));
app.use((_req, res) => res.status(404).json({ error: 'api 404' }));

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('siteFiles', () => {
  it('/ is the landing page for visitors and the app for members, revalidated, varying by cookie', async () => {
    const visitor = await request(app).get('/').expect(200);
    expect(visitor.text).toBe('<p>landing</p>');
    expect(visitor.headers['cache-control']).toBe('no-cache');
    expect(visitor.headers.vary).toMatch(/Cookie/);
    expect(visitor.headers['x-frame-options']).toBe('DENY');
    const member = await request(app).get('/').set('Cookie', 'x=1; av_sid=abc').expect(200);
    expect(member.text).toBe('<p>app</p>');
  });

  it('serves a file with the web headers; hashed assets for a year, the service worker revalidated', async () => {
    const asset = await request(app).get('/assets/app-abc123.js').expect(200);
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(asset.headers['content-security-policy-report-only']).toBe("default-src 'self'");
    const sw = await request(app).get('/sw.js').expect(200);
    expect(sw.headers['cache-control']).toBe('no-cache');
    await request(app).get('/favicon.ico').expect(200);
  });

  it('a missing hashed file is a 404, never the app', async () => {
    const res = await request(app).get('/assets/gone-000.js').expect(404);
    expect(res.text).not.toContain('app');
  });

  it('the build files that are not part of the site are a 404', async () => {
    for (const path of ['/_headers', '/web-headers.json', '/prerender/landing.html']) {
      await request(app).get(path).expect(404);
    }
  });

  it('any other path, dotfiles included, is a page of the app', async () => {
    for (const path of ['/projects/mine', '/settings/account', '/.htaccess']) {
      const res = await request(app).get(path).expect(200);
      expect(res.text).toBe('<p>app</p>');
      expect(res.headers['cache-control']).toBe('no-cache');
    }
  });

  it('leaves /api and non-GET requests to the API', async () => {
    const res = await request(app).get('/api/v1/health/live').expect(200);
    expect(res.body).toEqual({ ok: true });
    expect(res.headers['x-frame-options']).toBeUndefined();
    await request(app).get('/api/v1/nope').expect(404, { error: 'api 404' });
    await request(app).post('/projects/mine').expect(404, { error: 'api 404' });
  });
});

describe('start-webapp settings', () => {
  it('builds the MySQL URL from cPanel DB_* values, percent-encoding the password', () => {
    const url = mysqlUrlFromParts({
      DB_HOST: 'localhost',
      DB_PORT: '3306',
      DB_NAME: 'acct_app',
      DB_USER: 'acct_app',
      DB_PASSWORD: 'p@ss:w/rd#%',
    });
    expect(url).toBe('mysql://acct_app:p%40ss%3Aw%2Frd%23%25@localhost:3306/acct_app');
    expect(new URL(url).password).toBe('p%40ss%3Aw%2Frd%23%25');
    expect(mysqlUrlFromParts({})).toBeNull();
    // cPanel's PostgreSQL: a socket folder, and its own DATABASE_URL.
    expect(
      mysqlUrlFromParts({ DB_HOST: '/var/run/postgresql', DB_NAME: 'd', DB_USER: 'u' }),
    ).toBeNull();
  });

  it('fills only what .env left unset', () => {
    const env = webAppEnv(
      { DB_HOST: 'localhost', DB_NAME: 'd', DB_USER: 'u', DB_PASSWORD: 'p' },
      '/srv/app/apps/api',
    );
    expect(env.DATABASE_URL).toBe('mysql://u:p@localhost/d');
    expect(env.MIGRATION_DATABASE_URL).toBe(env.DATABASE_URL);
    expect(env.WEB_DIST_DIR).toBe('/srv/app/apps/web/dist');
    expect(env.WEB_SERVE_FILES).toBe('true');
    expect(env.STORAGE_DRIVER).toBe('disk');
    expect(env.STORAGE_DIR).toBe('/srv/app/.storage');
    const own = webAppEnv({ DATABASE_URL: 'mysql://a@localhost/x', WEB_SERVE_FILES: 'false' });
    expect(own.DATABASE_URL).toBe('mysql://a@localhost/x');
    expect(own.WEB_SERVE_FILES).toBe('false');
    expect('DATABASE_URL' in webAppEnv({})).toBe(false);
  });

  it('in a release archive: the site in web/ and the files in .storage next to dist/', () => {
    const release = mkdtempSync(join(tmpdir(), 'av-webapp-'));
    mkdirSync(join(release, 'web'));
    writeFileSync(join(release, 'web', 'index.html'), '<p>app</p>');
    writeFileSync(join(release, 'RELEASE'), 'commit=0e369d1abc\nbuilt=2026-12-17\n');
    try {
      const env = webAppEnv({}, release);
      expect(env.WEB_DIST_DIR).toBe(join(release, 'web'));
      expect(env.STORAGE_DIR).toBe(join(release, '.storage'));
      expect(env.APP_VERSION).toBe('0e369d1abc');
    } finally {
      rmSync(release, { recursive: true, force: true });
    }
  });
});
