import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { clearCacheEntries } from '../helpers/rate-limit.js';

// PP1.14-Y5 (D-666): on Yegara the API answers the site's own paths, rewritten into /api by
// LiteSpeed or reaching it unchanged: robots.txt, the sitemaps, and the link-preview pages built
// from the web's index.html under the web's own headers.
const ORIGIN = 'https://site.test';
const dist = mkdtempSync(join(tmpdir(), 'av-web-dist-'));
const INDEX = [
  '<!doctype html><html><head>',
  '<!--av:meta:start--><title>AyoungVest</title>',
  '<meta name="description" content="Where founders meet &amp; build" /><!--av:meta:end-->',
  '</head><body><div id="root"></div></body></html>',
].join('\n');
const WEB_HEADERS = {
  'Content-Security-Policy-Report-Only': "default-src 'self'; script-src 'self'",
  'X-Frame-Options': 'DENY',
};
writeFileSync(join(dist, 'index.html'), INDEX);
writeFileSync(join(dist, 'web-headers.json'), JSON.stringify(WEB_HEADERS));

const { app, container } = buildTestApp({
  jobScope: `test-${randomUUID()}`,
  config: { WEB_DIST_DIR: dist, APP_ORIGIN: ORIGIN },
});
const { prisma } = container;
const plain = buildTestApp({ jobScope: `test-${randomUUID()}` });

async function publicProfile() {
  const user = await createVerifiedUser(container, { displayName: 'Tigist <b>Bekele</b>' });
  await prisma.profile.update({
    where: { userId: user.id },
    data: { visibility: 'public', headline: null },
  });
  return user.id;
}

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCacheEntries(prisma, 'profile-meta:');
});
afterAll(async () => {
  await container.lifecycle.shutdown();
  await plain.container.lifecycle.shutdown();
  rmSync(dist, { recursive: true, force: true });
});

describe('GET /api/v1/web/pages/:kind/:id', () => {
  it('a public profile: its tags, escaped, under the web headers, indexable', async () => {
    const id = await publicProfile();
    const res = await asVisitor(app).get(`/api/v1/web/pages/u/${id}`).expect(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.text).toContain('<title>Tigist &lt;b&gt;Bekele&lt;/b&gt; — AyoungVest</title>');
    // No headline: index.html's description, as it stands there.
    expect(res.text).toContain('content="Where founders meet &amp; build"');
    expect(res.text).toContain(`<meta property="og:url" content="${ORIGIN}/u/${id}" />`);
    expect(res.text).toContain('<div id="root"></div>');
    expect(res.headers['x-robots-tag']).toBeUndefined();
    expect(res.headers['content-security-policy-report-only']).toBe(
      WEB_HEADERS['Content-Security-Policy-Report-Only'],
    );
    expect(res.headers['content-security-policy']).toBeUndefined(); // not the API's
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('a members-only profile or an unknown project: the generic page and noindex', async () => {
    const id = await publicProfile();
    await prisma.profile.update({ where: { userId: id }, data: { visibility: 'members' } });
    for (const path of [`u/${id}`, `projects/${randomUUID()}`, `opportunities/${randomUUID()}`]) {
      const res = await asVisitor(app).get(`/api/v1/web/pages/${path}`).expect(200);
      expect(res.text).toBe(INDEX);
      expect(res.headers['x-robots-tag']).toBe('noindex');
    }
  });

  it('a published Public summary project: title, summary, sector, stage and image', async () => {
    const owner = await createVerifiedUser(container);
    const id = randomUUID();
    const at = new Date('2026-11-20T10:00:00Z');
    await prisma.project.create({
      data: {
        id,
        ownerId: owner.id,
        title: 'Solar irrigation',
        summary: 'Pumps for smallholders.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
        status: 'published',
        visibility: 'public_summary',
        publishedAt: at,
        lastActivityAt: at,
        createdAt: at,
        members: { create: { userId: owner.id, permission: 'owner', joinedAt: at } },
      },
    });
    const res = await asVisitor(app).get(`/api/v1/web/pages/projects/${id}`).expect(200);
    expect(res.text).toContain('<title>Solar irrigation — AyoungVest</title>');
    expect(res.text).toMatch(/Pumps for smallholders\. \(Agri[^,]*, Idea[^)]*\)/i);
    expect(res.text).toContain('og:image');
    expect(res.headers['x-robots-tag']).toBeUndefined();
  });

  it('a malformed id or an unknown kind is a 404', async () => {
    await asVisitor(app).get('/api/v1/web/pages/u/not-a-uuid').expect(404);
    await asVisitor(app).get(`/api/v1/web/pages/posts/${randomUUID()}`).expect(404);
  });
});

describe("the site's paths reaching the API unchanged", () => {
  it('previews, robots.txt and the sitemaps answer as their /api forms', async () => {
    const id = await publicProfile();
    const page = await asVisitor(app).get(`/u/${id}`).expect(200);
    expect(page.text).toContain('Tigist &lt;b&gt;Bekele&lt;/b&gt;');
    const robots = await asVisitor(app).get('/robots.txt?x=1').expect(200);
    expect(robots.text).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
    expect(robots.text).toContain('Disallow: /admin');
    const index = await asVisitor(app).get('/sitemap.xml').expect(200);
    expect(index.text).toContain(`<loc>${ORIGIN}/sitemap-profiles.xml</loc>`);
    const profiles = await asVisitor(app).get('/sitemap-profiles.xml').expect(200);
    expect(profiles.text).toContain(`${ORIGIN}/u/${id}`);
    await asVisitor(app).get('/sitemap-opportunities.xml').expect(200);
  });

  it('other paths are not taken: /projects/new stays a 404 on the API', async () => {
    await asVisitor(app).get('/projects/new').expect(404);
    await asVisitor(app).post(`/u/${randomUUID()}`).expect(404);
  });
});

describe('without WEB_DIST_DIR (Render, until Y7)', () => {
  it('serves robots.txt under /api only, and no pages or aliases', async () => {
    const robots = await asVisitor(plain.app).get('/api/v1/web/robots.txt').expect(200);
    expect(robots.text).toContain(`Sitemap: ${plain.container.config.APP_ORIGIN}/sitemap.xml`);
    await asVisitor(plain.app).get(`/api/v1/web/pages/u/${randomUUID()}`).expect(404);
    await asVisitor(plain.app).get('/robots.txt').expect(404);
  });
});

describe('a release without the web files', () => {
  it('is a 500, never a page without its headers', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'av-web-empty-'));
    writeFileSync(join(empty, 'index.html'), INDEX);
    const broken = buildTestApp({
      jobScope: `test-${randomUUID()}`,
      config: { WEB_DIST_DIR: empty, APP_ORIGIN: ORIGIN },
    });
    try {
      await asVisitor(broken.app).get(`/api/v1/web/pages/u/${randomUUID()}`).expect(500);
    } finally {
      await broken.container.lifecycle.shutdown();
      rmSync(empty, { recursive: true, force: true });
    }
  });
});
