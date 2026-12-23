import { randomUUID } from 'node:crypto';

import sharp from 'sharp';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { asVisitor, createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { buildDiskTestApp } from '../helpers/disk-storage.js';
import { clearCounters } from '../helpers/rate-limit.js';

// PP1.3-S06 (PRF-07, SEC-04, PRIV-01): POST and DELETE /me/avatar against the real local storage.
const { app, container, close } = await buildDiskTestApp({ jobScope: `test-${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
let me: Client;

const png = (color = { r: 20, g: 120, b: 60 }) =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: color } })
    .png()
    .toBuffer();
const post = (client: Client, file: Buffer, name: string) =>
  client.agent
    .post('/api/v1/me/avatar')
    .set('X-CSRF-Token', client.csrf)
    .attach('file', file, name);
const avatarKey = async () =>
  (await prisma.profile.findUniqueOrThrow({ where: { userId: me.user.id } })).avatarKey;
const fetchObject = (url: string) =>
  fetch(url).then(async (r) => ({ status: r.status, body: Buffer.from(await r.arrayBuffer()) }));

beforeEach(async () => {
  await truncateAll(prisma);
  await clearCounters(prisma, 'rl:');
  me = await signInAs(app, container, await createVerifiedUser(container));
});
afterAll(() => close());

describe('POST /me/avatar (PRF-07)', () => {
  it('stores only a 512×512 WebP of at most 300 KB, readable at its public URL', async () => {
    const res = await post(me, await png(), 'photo.png').expect(200);
    const { avatarUrl } = res.body.data as { avatarUrl: string };
    expect(avatarUrl).toMatch(/\/avatars\/[0-9a-f-]+\.webp$/);
    const stored = await fetchObject(avatarUrl);
    expect(stored.status).toBe(200);
    expect(stored.body.length).toBeLessThanOrEqual(300 * 1024);
    expect(await sharp(stored.body).metadata()).toMatchObject({
      format: 'webp',
      width: 512,
      height: 512,
    });
    const profile = await me.agent.get('/api/v1/me/profile').expect(200);
    expect(profile.body.data.avatarUrl).toBe(avatarUrl);
  });

  it('judges the type by the bytes: a PNG named .jpg passes; GIF, text and non-multipart → 415', async () => {
    await post(me, await png(), 'photo.jpg').expect(200);
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } })
      .gif()
      .toBuffer();
    for (const [file, name] of [
      [gif, 'anim.gif'],
      [Buffer.from('not an image at all'), 'photo.png'],
    ] as const) {
      const res = await post(me, file, name).expect(415);
      expect(res.body.error.code).toBe('UNSUPPORTED_TYPE');
    }
    const json = await me.agent
      .post('/api/v1/me/avatar')
      .set('X-CSRF-Token', me.csrf)
      .send({ file: 'x' })
      .expect(415);
    expect(json.body.error.code).toBe('UNSUPPORTED_TYPE');
  });

  it('a file over 5 MB → 413 FILE_TOO_LARGE; no file → 422', async () => {
    const big = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(5 * 1024 * 1024)]);
    const res = await post(me, big, 'big.jpg').expect(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    const none = await me.agent
      .post('/api/v1/me/avatar')
      .set('X-CSRF-Token', me.csrf)
      .field('other', 'x')
      .expect(422);
    expect(none.body.error.details.fieldErrors).toEqual({ file: ['REQUIRED'] });
    expect(await avatarKey()).toBeNull();
  });

  it('a new photo replaces the old one, whose object is deleted', async () => {
    const first = (await post(me, await png(), 'a.png').expect(200)).body.data.avatarUrl as string;
    const second = (await post(me, await png({ r: 200, g: 10, b: 10 }), 'b.png').expect(200)).body
      .data.avatarUrl as string;
    expect(second).not.toBe(first);
    expect((await fetchObject(first)).status).toBe(404);
    expect((await fetchObject(second)).status).toBe(200);
  });

  it('[SEC-01] visitors 401; without CSRF 403', async () => {
    await asVisitor(app)
      .post('/api/v1/me/avatar')
      .attach('file', await png(), 'a.png')
      .expect(401);
    const res = await me.agent
      .post('/api/v1/me/avatar')
      .attach('file', await png(), 'a.png')
      .expect(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });
});

describe('DELETE /me/avatar', () => {
  it('clears the key and deletes the object; repeating it is fine', async () => {
    const url = (await post(me, await png(), 'a.png').expect(200)).body.data.avatarUrl as string;
    await me.agent.delete('/api/v1/me/avatar').set('X-CSRF-Token', me.csrf).expect(204);
    expect(await avatarKey()).toBeNull();
    expect((await fetchObject(url)).status).toBe(404);
    await me.agent.delete('/api/v1/me/avatar').set('X-CSRF-Token', me.csrf).expect(204);
  });
});
