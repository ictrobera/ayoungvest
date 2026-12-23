import { randomUUID } from 'node:crypto';

import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { registerOutboxHandlers } from '../../src/jobs/index.js';
import { projectMetaKey } from '../../src/modules/projects/application/project-meta.service.js';
import { newId } from '../../src/shared/domain/ids.js';
import { OutboxDispatcher, OutboxHandlerRegistry } from '../../src/shared/infrastructure/outbox.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { FakeClock } from '../helpers/clock.js';
import { truncateAll } from '../helpers/db.js';
import { buildDiskTestApp, linkSecondsLeft } from '../helpers/disk-storage.js';
import { clearCacheEntries, clearCounters } from '../helpers/rate-limit.js';

// PP1.6-S08 (SI-03, D-f, D-305 A-9, A-10): link previews of projects: one generic answer for
// everything not previewable, English labels, the stable image link and cache clearing.
const clock = new FakeClock(new Date());
const { app, container, close } = await buildDiskTestApp({
  clock,
  jobScope: `test-${randomUUID()}`,
});
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let id: string;
let jpeg: Buffer;
const GENERIC = {
  indexable: false,
  title: null,
  summary: null,
  primarySector: null,
  stage: null,
  imageUrl: null,
};

const quiet = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };
const registry = new OutboxHandlerRegistry();
const dispatcher = new OutboxDispatcher({
  prisma,
  registry,
  clock,
  logger: quiet,
  errorReporter: { captureException: () => {}, flush: async () => {} },
  random: () => 0.5,
});
const deliver = async () => {
  while ((await dispatcher.pollOnce()) > 0);
};
const meta = async (projectId = id) =>
  (await asVisitor(app).get(`/api/v1/projects/${projectId}/meta`).expect(200)).body.data;
const ogImage = (projectId = id) =>
  asVisitor(app).get(`/api/v1/projects/${projectId}/og-image`).redirects(0).expect(302);
const call = (method: 'post' | 'put', path: string, body: object = {}) =>
  owner.agent[method](`/api/v1/projects/${id}/${path}`).set('X-CSRF-Token', owner.csrf).send(body);

beforeAll(async () => {
  registerOutboxHandlers(registry, container);
  jpeg = await sharp({
    create: { width: 800, height: 400, channels: 3, background: { r: 0, g: 100, b: 50 } },
  })
    .jpeg()
    .toBuffer();
});
beforeEach(async () => {
  await truncateAll(prisma);
  await clearCacheEntries(container.prisma, 'project-meta:');
  await clearCounters(container.prisma, 'rl');
  await prisma.legalDocument.create({
    data: {
      id: newId(),
      type: 'ip_notice',
      version: '0',
      locale: 'en',
      url: '/legal/ip/0',
      publishedAt: new Date(),
    },
  });
  owner = await signInAs(app, container, await createVerifiedUser(container));
  id = (
    await owner.agent
      .post('/api/v1/projects')
      .set('X-CSRF-Token', owner.csrf)
      .send({
        title: 'Soil sensors',
        summary: 'Sensors.',
        type: 'startup',
        stage: 'idea',
        primarySector: 'agritech',
      })
      .expect(201)
  ).body.data.id;
});
afterAll(() => close());

describe('[SI-03] preview meta', () => {
  it('identical generic answers for drafts, other levels, unknown and malformed ids', async () => {
    const draft = await asVisitor(app).get(`/api/v1/projects/${id}/meta`).expect(200);
    expect(draft.headers['x-robots-tag']).toBe('noindex');
    expect(draft.body.data).toEqual(GENERIC);
    await call('post', 'publish', { visibility: 'members', ipNoticeAcknowledged: true }).expect(
      200,
    );
    expect(await meta()).toEqual(GENERIC);
    const unknown = randomUUID();
    expect(await meta(unknown)).toEqual(GENERIC);
    expect(await meta('not-a-uuid')).toEqual(GENERIC);
    // R1b-F2 (D-627): the generic answer isn't cached, so random ids add no rows.
    const keys = [id, unknown].map(projectMetaKey);
    expect(await prisma.cacheEntry.count({ where: { key: { in: keys } } })).toBe(0);
  });

  it('[A-9, A-10] Public summary: allowed fields, English labels, the stable image link', async () => {
    await call('post', 'publish', {
      visibility: 'public_summary',
      ipNoticeAcknowledged: true,
    }).expect(200);
    const data = await meta();
    expect(data).toEqual({
      indexable: true,
      title: 'Soil sensors',
      summary: 'Sensors.',
      primarySector: 'Agriculture and food',
      stage: expect.any(String),
      imageUrl: `${new URL(container.config.API_ORIGIN).origin}/api/v1/projects/${id}/og-image`,
    });
    expect(data.stage).not.toBe('idea'); // a label, not the code
  });

  it('cleared after a change of level, unpublishing and deletion', async () => {
    await call('post', 'publish', {
      visibility: 'public_summary',
      ipNoticeAcknowledged: true,
    }).expect(200);
    expect((await meta()).indexable).toBe(true); // now cached
    await call('put', 'visibility', { visibility: 'members' }).expect(200);
    expect((await meta()).indexable).toBe(true); // stale until the handler runs
    await deliver();
    expect(await meta()).toEqual(GENERIC);
    await call('put', 'visibility', { visibility: 'public_summary' }).expect(200);
    await deliver();
    expect((await meta()).indexable).toBe(true);
    await call('post', 'unpublish').expect(200);
    await deliver();
    expect(await meta()).toEqual(GENERIC);
    await call('post', 'publish', { visibility: 'public_summary' }).expect(200);
    await deliver();
    expect((await meta()).indexable).toBe(true);
    await owner.agent
      .delete(`/api/v1/projects/${id}`)
      .set('X-CSRF-Token', owner.csrf)
      .send({ confirmTitle: 'Soil sensors' })
      .expect(204);
    await deliver();
    expect(await meta()).toEqual(GENERIC);
  });
});

describe('[A-10] preview image', () => {
  const fallback = () => `${container.config.APP_ORIGIN}/og-default.png`;

  it('the default image without a cover and for anything not previewable', async () => {
    expect((await ogImage()).headers.location).toBe(fallback()); // a draft
    expect((await ogImage('not-a-uuid')).headers.location).toBe(fallback());
    await call('post', 'publish', {
      visibility: 'public_summary',
      ipNoticeAcknowledged: true,
    }).expect(200);
    const res = await ogImage();
    expect(res.headers.location).toBe(fallback());
    expect(res.headers['cache-control']).toBe('public, max-age=300');
  });

  it('a fresh cover link for a previewable project with a cover', async () => {
    const mediaId = (
      await owner.agent
        .post(`/api/v1/projects/${id}/media`)
        .set('X-CSRF-Token', owner.csrf)
        .attach('file', jpeg, 'cover.jpg')
        .expect(201)
    ).body.data.id;
    await call('put', 'cover', { mediaId }).expect(204);
    expect((await ogImage()).headers.location).toBe(fallback()); // still a draft
    await call('post', 'publish', {
      visibility: 'public_summary',
      ipNoticeAcknowledged: true,
    }).expect(200);
    const location = (await ogImage()).headers.location as string;
    expect(linkSecondsLeft(location)).toBeGreaterThan(590);
    expect(linkSecondsLeft(location)).toBeLessThanOrEqual(600);
    const image = await fetch(location);
    expect(image.status).toBe(200);
    expect((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).format).toBe('webp');
  });
});
