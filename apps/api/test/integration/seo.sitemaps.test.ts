import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { buildTestApp } from '../helpers/app.js';
import { asVisitor, createVerifiedUser } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.14-S04 (plan T21, PRF-06; D-593): the sitemap index and the profiles and projects sitemaps
// list exactly what a visitor may open, and nothing else.
const { app, container } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma, config } = container;
const ORIGIN = config.APP_ORIGIN;

const get = async (name: string) => {
  const res = await asVisitor(app).get(`/api/v1/sitemaps/${name}`).expect(200);
  expect(res.headers['content-type']).toMatch(/^application\/xml/);
  expect(res.headers['cache-control']).toBe('public, max-age=3600');
  return res.text;
};
const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

async function publicProfile(extra: Parameters<typeof createVerifiedUser>[1] = {}) {
  const user = await createVerifiedUser(container, extra);
  await prisma.profile.update({ where: { userId: user.id }, data: { visibility: 'public' } });
  return user.id;
}

async function project(ownerId: string, data: Record<string, unknown> = {}) {
  const id = randomUUID();
  const at = new Date('2026-11-20T10:00:00Z');
  await prisma.project.create({
    data: {
      id,
      ownerId,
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
      members: { create: { userId: ownerId, permission: 'owner', joinedAt: at } },
      ...data,
    },
  });
  return id;
}

beforeEach(() => truncateAll(prisma));
afterAll(() => prisma.$disconnect());

describe('GET /sitemaps/index.xml', () => {
  it('lists the profiles, projects and opportunities sitemaps on the web origin', async () => {
    const xml = await get('index.xml');
    expect(xml).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(locs(xml)).toEqual([
      `${ORIGIN}/sitemap-profiles.xml`,
      `${ORIGIN}/sitemap-projects.xml`,
      `${ORIGIN}/sitemap-opportunities.xml`,
    ]);
  });
});

describe('GET /sitemaps/profiles.xml', () => {
  it('[PRF-06] lists public profiles of active accounts only', async () => {
    const listed = await publicProfile();
    await createVerifiedUser(container); // members-only (the default)
    await publicProfile({ status: 'suspended' });
    await publicProfile({ status: 'banned' });
    const hidden = await publicProfile();
    await prisma.profile.update({
      where: { userId: hidden },
      data: { moderationStatus: 'hidden' },
    });
    const deleted = await publicProfile();
    await prisma.profile.update({ where: { userId: deleted }, data: { deletedAt: new Date() } });
    const restricted = await publicProfile();
    await prisma.userProcessingRestriction.create({
      data: { userId: restricted, reason: 'objection', appliedBy: listed, appliedAt: new Date() },
    });

    const xml = await get('profiles.xml');
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(locs(xml)).toEqual([`${ORIGIN}/u/${listed}`]);
    expect(xml).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
  });

  it('is an empty, valid urlset when nothing is public', async () => {
    const xml = await get('profiles.xml');
    expect(locs(xml)).toEqual([]);
    expect(xml).toContain('</urlset>');
  });
});

describe('GET /sitemaps/projects.xml', () => {
  it('lists published public-summary projects only, with their last change', async () => {
    const owner = await createVerifiedUser(container);
    const listed = await project(owner.id);
    await project(owner.id, { status: 'draft', publishedAt: null });
    await project(owner.id, { status: 'archived' });
    await project(owner.id, { visibility: 'members' });
    await project(owner.id, { visibility: 'invited' });
    await project(owner.id, { visibility: 'private' });
    await project(owner.id, { moderationStatus: 'hidden' });
    await project(owner.id, { moderationStatus: 'removed' });
    await project(owner.id, { deletedAt: new Date() });
    const updated = await prisma.project.findUniqueOrThrow({ where: { id: listed } });

    const xml = await get('projects.xml');
    expect(locs(xml)).toEqual([`${ORIGIN}/projects/${listed}`]);
    expect(xml).toContain(`<lastmod>${updated.updatedAt.toISOString().slice(0, 10)}</lastmod>`);
  });
});
