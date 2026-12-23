import { randomUUID } from 'node:crypto';

import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { newId } from '../../src/shared/domain/ids.js';
import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { buildDiskTestApp, linkSecondsLeft } from '../helpers/disk-storage.js';
import { exe, office, pdf } from '../helpers/office.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.6-S07 (PRJ-04, PRJ-06, SI-03, PRIV-01, A-8): project files against PostgreSQL and the
// local object store: limits, types, re-encoding, order, cover, deletion and 10-minute links.
const { app, container, close } = await buildDiskTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let owner: Client;
let member: Client;
let id: string;
let jpeg: Buffer;

const send = (file: Buffer, name: string, client = owner) =>
  client.agent
    .post(`/api/v1/projects/${id}/media`)
    .set('X-CSRF-Token', client.csrf)
    .attach('file', file, name);
const put = (path: string, body: object, client = owner) =>
  client.agent.put(`/api/v1/projects/${id}/${path}`).set('X-CSRF-Token', client.csrf).send(body);
const link = (mediaId: string, client: Client | null = owner) =>
  (client ? client.agent : asVisitor(app)).get(`/api/v1/projects/${id}/media/${mediaId}/url`);
const files = () =>
  prisma.projectMedia.findMany({ where: { projectId: id }, orderBy: { position: 'asc' } });

async function publishPublic() {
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
  await owner.agent
    .post(`/api/v1/projects/${id}/publish`)
    .set('X-CSRF-Token', owner.csrf)
    .send({ visibility: 'public_summary', ipNoticeAcknowledged: true })
    .expect(200);
}

beforeAll(async () => {
  jpeg = await sharp({
    create: { width: 2400, height: 1200, channels: 3, background: { r: 200, g: 50, b: 0 } },
  })
    .jpeg()
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '9/1 1/1 0/1' } })
    .toBuffer();
});
beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  owner = await signInAs(app, container, await createVerifiedUser(container));
  member = await signInAs(app, container, await createVerifiedUser(container));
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

describe('[PRJ-04] limits and types', () => {
  it('the 11th image → 409; the 4th document → 409', async () => {
    for (let i = 0; i < 10; i += 1) await send(jpeg, `p${i}.jpg`).expect(201);
    expect((await send(jpeg, 'p10.jpg').expect(409)).body.error.code).toBe('MEDIA_LIMIT');
    await send(pdf(), 'plan.pdf').expect(201);
    await send(office('docx'), 'plan.docx').expect(201);
    await send(office('xlsx'), 'budget.xlsx').expect(201);
    expect((await send(office('pptx'), 'deck.pptx').expect(409)).body.error.code).toBe(
      'MEDIA_LIMIT',
    );
    expect(await prisma.projectMedia.count()).toBe(13);
  });

  it('an 11 MB document → 413; an EXE named .pdf, macros and HEIC → 415', async () => {
    const big = Buffer.concat([pdf(), Buffer.alloc(11 * 1024 * 1024)]);
    expect((await send(big, 'big.pdf').expect(413)).body.error.code).toBe('FILE_TOO_LARGE');
    await send(exe(), 'plan.pdf').expect(415);
    await send(office('docm'), 'plan.docx').expect(415);
    await send(office('docx'), 'plan.docm').expect(415); // a macro name is refused too (A-8)
    const heic = Buffer.concat([
      Buffer.from([0, 0, 0, 24]),
      Buffer.from('ftypheic'),
      Buffer.alloc(64),
    ]);
    await send(heic, 'photo.heic').expect(415);
    expect(await prisma.projectMedia.count()).toBe(0);
  });

  it('[SEC-04] an Office file over 50 MB unpacked (a zip bomb) → 413 (PP1.14-S03, D-596)', async () => {
    const bomb = office('xlsx', { 'xl/bomb.xml': '0'.repeat(50 * 1024 * 1024 + 1) });
    expect(bomb.length).toBeLessThan(1024 * 1024);
    const res = await send(bomb, 'budget.xlsx').expect(413);
    expect(res.body.error.code).toBe('DOCUMENT_TOO_LARGE_UNPACKED');
    await send(office('xlsx'), 'budget.xlsx').expect(201);
    expect(await prisma.projectMedia.count()).toBe(1);
  });

  it('[PRIV-01] images are stored as WebP within 1600 px, without EXIF; history and event', async () => {
    const res = await send(jpeg, 'field.jpg').expect(201);
    expect(res.body.data).toMatchObject({
      kind: 'image',
      filename: 'field.jpg',
      mime: 'image/webp',
      width: 1600,
      height: 800,
    });
    const stored = await fetch((await link(res.body.data.id).expect(200)).body.data.url);
    const meta = await sharp(Buffer.from(await stored.arrayBuffer())).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 1600 });
    expect(meta.exif).toBeUndefined();
    expect(await prisma.projectRevision.count({ where: { projectId: id, section: 'media' } })).toBe(
      1,
    );
    expect(await prisma.outboxEvent.count({ where: { type: 'ProjectUpdated' } })).toBe(1);
    const project = (await owner.agent.get(`/api/v1/projects/${id}`).expect(200)).body.data;
    expect(project.media).toMatchObject([{ id: res.body.data.id, position: 0 }]);
  });
});

describe('[PRJ-04] order, cover and delete', () => {
  it('orders all files, sets an image as cover, deleting it clears the cover', async () => {
    const a = (await send(jpeg, 'a.jpg').expect(201)).body.data.id;
    const b = (await send(jpeg, 'b.jpg').expect(201)).body.data.id;
    const doc = (await send(pdf(), 'plan.pdf').expect(201)).body.data.id;
    await put('media/order', { mediaIds: [doc, a] }).expect(422);
    await put('media/order', { mediaIds: [b, doc, a] }).expect(204);
    expect((await files()).map((m) => m.id)).toEqual([b, doc, a]);
    await put('cover', { mediaId: doc }).expect(422);
    await put('cover', { mediaId: a }).expect(204);
    expect((await prisma.project.findUniqueOrThrow({ where: { id } })).coverMediaId).toBe(a);
    const before = (await link(a).expect(200)).body.data.url;
    await owner.agent
      .delete(`/api/v1/projects/${id}/media/${a}`)
      .set('X-CSRF-Token', owner.csrf)
      .expect(204);
    expect((await prisma.project.findUniqueOrThrow({ where: { id } })).coverMediaId).toBeNull();
    expect((await fetch(before)).status).toBe(404); // the object is gone
    await owner.agent
      .delete(`/api/v1/projects/${id}/media/${a}`)
      .set('X-CSRF-Token', owner.csrf)
      .expect(404);
  });
});

describe('[PRJ-06] links', () => {
  it('documents download; links last 10 minutes; visitors get the cover only', async () => {
    const cover = (await send(jpeg, 'a.jpg').expect(201)).body.data.id;
    const other = (await send(jpeg, 'b.jpg').expect(201)).body.data.id;
    const doc = (await send(pdf(), 'Plan é.pdf').expect(201)).body.data.id;
    await put('cover', { mediaId: cover }).expect(204);
    const signed = (await link(doc).expect(200)).body.data;
    expect(new Date(signed.expiresAt).getTime() - Date.now()).toBeLessThanOrEqual(600_000);
    expect(linkSecondsLeft(signed.url)).toBeGreaterThan(590);
    expect(linkSecondsLeft(signed.url)).toBeLessThanOrEqual(600);
    const download = await fetch(signed.url);
    expect(download.headers.get('content-disposition')).toMatch(
      /^attachment; filename="Plan _.pdf"/,
    );
    // A draft: nobody outside the team.
    await link(cover, member).expect(404);
    await link(cover, null).expect(404);
    await publishPublic();
    await link(cover, null).expect(200);
    await link(other, null).expect(404);
    await link(doc, null).expect(404);
    await link(doc, member).expect(200); // signed-in members see the full project
    await link('not-a-uuid', null).expect(404);
  });

  it('[SEC-01] an invited-only project: members get the same answer as for the project', async () => {
    const mediaId = (await send(jpeg, 'a.jpg').expect(201)).body.data.id;
    await owner.agent
      .post(`/api/v1/projects/${id}/publish`)
      .set('X-CSRF-Token', owner.csrf)
      .send({ visibility: 'invited' })
      .expect(200);
    expect((await link(mediaId, member).expect(403)).body.error.code).toBe('PROJECT_PRIVATE');
  });
});

describe('[SEC-01] authorization', () => {
  it('outsiders and visitors cannot change files; archived projects are read-only', async () => {
    const mediaId = (await send(jpeg, 'a.jpg').expect(201)).body.data.id;
    await send(jpeg, 'x.jpg', member).expect(404);
    await member.agent
      .delete(`/api/v1/projects/${id}/media/${mediaId}`)
      .set('X-CSRF-Token', member.csrf)
      .expect(404);
    await put('cover', { mediaId }, member).expect(404);
    await asVisitor(app)
      .post(`/api/v1/projects/${id}/media`)
      .attach('file', jpeg, 'a.jpg')
      .expect((r) => expect([401, 403]).toContain(r.status));
    await prisma.project.update({ where: { id }, data: { status: 'archived' } });
    expect((await send(jpeg, 'b.jpg').expect(409)).body.error.code).toBe('PROJECT_ARCHIVED');
    expect(await prisma.projectMedia.count()).toBe(1);
  });
});
