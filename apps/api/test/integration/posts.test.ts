import { randomUUID } from 'node:crypto';

import { formatMention } from '@ayoungvest/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { buildDiskTestApp, linkSecondsLeft } from '../helpers/disk-storage.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.8-S03 (NET-05, NET-07, NET-14, TRS-02; D-339 A-1, A-2; D-345): posts against PostgreSQL and
// the local object store. Small mention caps so the limits can be reached.
process.env.MENTIONS_PER_ITEM = '2';
process.env.MENTIONS_PER_DAY = '3';
const { app, container, close } = await buildDiskTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let author: Client;
let reader: Client;
let png: Buffer;

const post = (body: object, client = author) =>
  client.agent.post('/api/v1/posts').set('X-CSRF-Token', client.csrf).send(body);
const edit = (id: string, body: object, client = author) =>
  client.agent.patch(`/api/v1/posts/${id}`).set('X-CSRF-Token', client.csrf).send(body);
const upload = (client = author) =>
  client.agent
    .post('/api/v1/posts/media')
    .set('X-CSRF-Token', client.csrf)
    .attach('file', png, 'photo.png');
const base = { body: 'First sensors in the field.', category: 'progress' };
const mention = (client: Client, name = 'Member') => formatMention(name, client.user.id);

beforeAll(async () => {
  png = await sharp({
    create: { width: 2000, height: 1000, channels: 3, background: { r: 10, g: 120, b: 60 } },
  })
    .png()
    .toBuffer();
});
beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(container.prisma, 'rl');
  author = await signInAs(app, container, await createVerifiedUser(container));
  reader = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => close());

describe('[NET-05] publishing', () => {
  it('a post with a category, checked links and its own images', async () => {
    const image = (await upload().expect(201)).body.data;
    expect(linkSecondsLeft(image.previewUrl)).toBeGreaterThan(590);
    expect(linkSecondsLeft(image.previewUrl)).toBeLessThanOrEqual(600);
    const res = await post({
      ...base,
      links: [' https://Example.com/plan '],
      mediaIds: [image.mediaId],
    }).expect(201);
    expect(res.body.data).toMatchObject({
      body: base.body,
      category: 'progress',
      links: [{ url: 'https://example.com/plan', host: 'example.com' }],
      media: [{ id: image.mediaId, width: 1600, height: 800 }],
      likeCount: 0,
      editedAt: null,
      mentionsDowngraded: { overItemCap: 0, overDailyCap: 0, notAllowed: 0 },
    });
    expect(await prisma.outboxEvent.count({ where: { type: 'PostCreated' } })).toBe(1);
    expect(await prisma.contentRevision.count()).toBe(1);
  });

  it('refuses 3,001 characters, 5 images, unknown categories and someone else’s or used images', async () => {
    await post({ ...base, body: 'x'.repeat(3_001) }).expect(422);
    await post({ ...base, category: 'news' }).expect(422);
    await post({ ...base, mediaIds: Array.from({ length: 5 }, () => randomUUID()) }).expect(422);
    const theirs = (await upload(reader).expect(201)).body.data.mediaId;
    const res = await post({ ...base, mediaIds: [theirs] }).expect(422);
    expect(res.body.error.details.fieldErrors).toEqual({ mediaIds: ['INVALID'] });
    const mine = (await upload().expect(201)).body.data.mediaId;
    await post({ ...base, mediaIds: [mine] }).expect(201);
    await post({ ...base, mediaIds: [mine] }).expect(422); // already used
    expect(await prisma.post.count()).toBe(1);
  });
});

describe('[A-1, TRS-02] reading', () => {
  it('members read posts; visitors, blocked people and unknown links get one "not found"', async () => {
    const id = (await post(base).expect(201)).body.data.id;
    const res = await reader.agent.get(`/api/v1/posts/${id}`).expect(200);
    expect(res.headers['x-robots-tag']).toBe('noindex');
    expect(res.body.data.author.id).toBe(author.user.id);
    const visitor = await asVisitor(app).get(`/api/v1/posts/${id}`).expect(404);
    const missing = await asVisitor(app).get(`/api/v1/posts/${randomUUID()}`).expect(404);
    expect(visitor.body.error.code).toBe('POST_NOT_FOUND');
    expect(missing.body.error.code).toBe(visitor.body.error.code);
    await prisma.block.create({
      data: {
        blockerId: author.user.id,
        blockedId: reader.user.id,
        createdAt: new Date(),
      },
    });
    await container.cache.del(`blocks:${reader.user.id}`);
    await reader.agent.get(`/api/v1/posts/${id}`).expect(404);
  });
});

describe('[NET-07] mentions', () => {
  it('links active members; blocked people, yourself and unknown ids become plain text', async () => {
    const blocked = await createVerifiedUser(container);
    await prisma.block.create({
      data: {
        blockerId: blocked.id,
        blockedId: author.user.id,
        createdAt: new Date(),
      },
    });
    const body = `Thanks ${mention(reader, 'Liya')} ${formatMention('X', blocked.id)} ${mention(author, 'Me')} ${formatMention('Nobody', randomUUID())}`;
    const res = await post({ ...base, body }).expect(201);
    expect(res.body.data.body).toBe(`Thanks ${mention(reader, 'Liya')} @X @Me @Nobody`);
    expect(res.body.data.mentionsDowngraded).toEqual({
      overItemCap: 0,
      overDailyCap: 0,
      notAllowed: 3,
    });
    expect(await prisma.mention.findMany({ select: { mentionedUserId: true } })).toEqual([
      { mentionedUserId: reader.user.id },
    ]);
    expect(await prisma.outboxEvent.count({ where: { type: 'MentionCreated' } })).toBe(1);
  });

  it('caps per post and per day (2 and 3 in this test)', async () => {
    const people = await Promise.all([1, 2, 3, 4].map(() => createVerifiedUser(container)));
    const tokens = people.map((p, i) => formatMention(`P${i}`, p.id));
    const first = await post({ ...base, body: tokens.slice(0, 3).join(' ') }).expect(201);
    expect(first.body.data.mentionsDowngraded).toMatchObject({ overItemCap: 1 });
    const second = await post({ ...base, body: tokens.slice(2, 4).join(' ') }).expect(201);
    expect(second.body.data.mentionsDowngraded).toMatchObject({ overDailyCap: 1 });
    expect(await prisma.mention.count()).toBe(3);
  });
});

describe('editing and deleting', () => {
  it('edits keep every version, show "Edited" and only add new mentions', async () => {
    const id = (await post({ ...base, body: `Hi ${mention(reader)}` }).expect(201)).body.data.id;
    const other = await createVerifiedUser(container);
    const res = await edit(id, {
      body: `Hi ${mention(reader)} and ${formatMention('O', other.id)}`,
    }).expect(200);
    expect(res.body.data.editedAt).not.toBeNull();
    expect(await prisma.contentRevision.count({ where: { targetId: id } })).toBe(2);
    expect(
      (await prisma.mention.findMany({ select: { mentionedUserId: true } }))
        .map((m) => m.mentionedUserId)
        .sort(),
    ).toEqual([reader.user.id, other.id].sort());
    await edit(id, { category: 'question' }, reader).expect(404); // not the author
  });

  it('an edit of the text alone keeps the links and images', async () => {
    const mediaId = (await upload().expect(201)).body.data.mediaId;
    const id = (
      await post({ ...base, links: ['https://example.com'], mediaIds: [mediaId] }).expect(201)
    ).body.data.id;
    const res = await edit(id, { body: 'Only the text changes.' }).expect(200);
    expect(res.body.data.links).toEqual([{ url: 'https://example.com/', host: 'example.com' }]);
    expect(res.body.data.media.map((m: { id: string }) => m.id)).toEqual([mediaId]);
  });

  it('only the author deletes; the post is then gone for everyone', async () => {
    const id = (await post(base).expect(201)).body.data.id;
    await reader.agent.delete(`/api/v1/posts/${id}`).set('X-CSRF-Token', reader.csrf).expect(404);
    await author.agent.delete(`/api/v1/posts/${id}`).set('X-CSRF-Token', author.csrf).expect(204);
    await author.agent.get(`/api/v1/posts/${id}`).expect(404);
    await reader.agent.get(`/api/v1/posts/${id}`).expect(404);
    expect(await prisma.outboxEvent.count({ where: { type: 'PostDeleted' } })).toBe(1);
  });
});
