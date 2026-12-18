import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { strFromU8, unzipSync } from 'fflate';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobs } from '../../src/jobs/runner.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { buildDiskTestApp } from '../helpers/disk-storage.js';
import { clearCounters } from '../helpers/rate-limit.js';

// The whole API on STORAGE_DRIVER=disk (PP1.14-Y1, D-646): the /files routes, an avatar
// upload with its size and type limits, and the data export built from files on disk and
// downloaded through a signed link, as on Yegara.
const PASSWORD = 'correct horse battery';
type DiskApp = Awaited<ReturnType<typeof buildDiskTestApp>>;
type Client = Awaited<ReturnType<typeof signInAs>>;
let disk: DiskApp;
let passwordHash: string;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const path = (url: string) => new URL(url).pathname + new URL(url).search;

beforeAll(async () => {
  disk = await buildDiskTestApp({ jobScope: `test-${randomUUID()}` });
  passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
  startJobs(disk.container);
});
beforeEach(async () => {
  await truncateAll(disk.container.prisma);
  await clearCounters(disk.container.prisma, 'rl:');
  disk.clock.set(new Date());
});
afterAll(() => disk.close());

const member = async () =>
  signInAs(disk.app, disk.container, await createVerifiedUser(disk.container, { passwordHash }));

describe('GET /files (disk storage)', () => {
  it('serves a public file to anyone, embeddable from the web origin, under the API CSP', async () => {
    const key = `avatars/${newId()}.webp`;
    await disk.container.storage.put({
      bucket: 'public',
      key,
      body: Buffer.from('WEBP'),
      contentType: 'image/webp',
    });
    const res = await request(disk.app)
      .get(path(disk.container.storage.publicUrl(key)))
      .expect(200);
    expect(res.headers).toMatchObject({
      'content-type': 'image/webp',
      'content-length': '4',
      'cache-control': 'public, max-age=31536000, immutable',
      'cross-origin-resource-policy': 'cross-origin',
      'x-content-type-options': 'nosniff',
    });
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(Buffer.from(res.body as Buffer).toString()).toBe('WEBP');
    await request(disk.app)
      .head(path(disk.container.storage.publicUrl(key)))
      .expect(200);
  });

  it('a private file needs its own unexpired signature: altered links → 403, missing file → 404', async () => {
    const key = `posts/${newId()}.webp`;
    await disk.container.storage.put({
      bucket: 'private',
      key,
      body: Buffer.from('IMG'),
      contentType: 'image/webp',
    });
    const url = new URL(await disk.container.storage.getSignedUrl(key, 60));
    await request(disk.app).get(path(url.href)).expect(200);

    const altered = (change: (u: URL) => void) => {
      const u = new URL(url.href);
      change(u);
      return request(disk.app).get(path(u.href));
    };
    await altered((u) => (u.search = '')).expect(403);
    await altered((u) => u.searchParams.set('sig', 'x'.repeat(43))).expect(403);
    await altered((u) =>
      u.searchParams.set('exp', String(Number(u.searchParams.get('exp')) + 600)),
    ).expect(403);
    await altered((u) => u.searchParams.set('dl', 'attachment; filename="x.exe"')).expect(403);
    // Someone else's private file with this signature, and the public folder, are refused.
    await altered((u) => (u.pathname = u.pathname.replace(key, `posts/${newId()}.webp`))).expect(
      403,
    );
    await request(disk.app).get(`/api/v1/files/public/${key}`).expect(404);
    // A signed link to a file that is gone.
    await disk.container.storage.delete({ bucket: 'private', key });
    await request(disk.app).get(path(url.href)).expect(404);
  });

  it('refuses keys outside the layout', async () => {
    for (const p of [
      '/api/v1/files/public/..%2F..%2Fetc/passwd',
      '/api/v1/files/public/Avatars/x.webp',
    ]) {
      await request(disk.app).get(p).expect(404);
    }
  });

  it('answers 404 when storage is S3', async () => {
    const { app, container } = buildTestApp();
    await request(app).get('/api/v1/files/public/avatars/x.webp').expect(404);
    await request(app).get('/api/v1/files/private/posts/x.webp?exp=1&sig=x').expect(404);
    await container.lifecycle.shutdown();
  });
});

describe('uploads and the export on disk', () => {
  const upload = (me: Client, file: Buffer, name: string) =>
    me.agent.post('/api/v1/me/avatar').set('X-CSRF-Token', me.csrf).attach('file', file, name);

  it('[PRF-07] an avatar is stored on disk and served; limits hold; a new one deletes the old', async () => {
    const me = await member();
    const png = (r: number) =>
      sharp({ create: { width: 900, height: 600, channels: 3, background: { r, g: 90, b: 40 } } })
        .png()
        .toBuffer();
    const first = (await upload(me, await png(10), 'a.png').expect(200)).body.data
      .avatarUrl as string;
    expect(
      first.startsWith(`${disk.container.config.API_ORIGIN}/api/v1/files/public/avatars/`),
    ).toBe(true);
    const stored = await fetch(first);
    expect(stored.status).toBe(200);
    expect(await sharp(Buffer.from(await stored.arrayBuffer())).metadata()).toMatchObject({
      format: 'webp',
      width: 512,
    });

    const big = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(5 * 1024 * 1024)]);
    expect((await upload(me, big, 'big.jpg').expect(413)).body.error.code).toBe('FILE_TOO_LARGE');
    expect(
      (await upload(me, Buffer.from('not an image'), 'x.png').expect(415)).body.error.code,
    ).toBe('UNSUPPORTED_TYPE');

    const second = (await upload(me, await png(200), 'b.png').expect(200)).body.data
      .avatarUrl as string;
    expect(second).not.toBe(first);
    expect((await fetch(first)).status).toBe(404);
    expect((await fetch(second)).status).toBe(200);
    // The old file is gone from the disk, not only unlinked.
    const files = await readdir(join(disk.dir, 'public', 'avatars'));
    expect(files).toContain(second.split('/').pop());
    expect(files).not.toContain(first.split('/').pop());
  });

  it('[PRF-09] the export streams files from disk into the ZIP and downloads through a signed link', async () => {
    const me = await member();
    const { prisma, storage } = disk.container;
    const avatarKey = `avatars/${newId()}.webp`;
    await storage.put({
      bucket: 'public',
      key: avatarKey,
      body: Buffer.from('PHOTO'),
      contentType: 'image/webp',
    });
    await prisma.profile.update({ where: { userId: me.user.id }, data: { avatarKey } });

    await me.agent
      .post('/api/v1/auth/reauthenticate')
      .set('X-CSRF-Token', me.csrf)
      .send({ password: PASSWORD })
      .expect(204);
    const exportId = (
      await me.agent
        .post('/api/v1/me/data-exports')
        .set('X-CSRF-Token', me.csrf)
        .send({})
        .expect(202)
    ).body.data.id as string;
    const start = Date.now();
    for (;;) {
      const row = await prisma.dataExport.findUniqueOrThrow({ where: { id: exportId } });
      if (row.status === 'ready') break;
      if (row.status === 'failed' || Date.now() - start > 10_000) throw new Error(row.status);
      await sleep(50);
    }

    const link = await me.agent.get(`/api/v1/me/data-exports/${exportId}/download`).expect(302);
    const location = link.headers.location!;
    expect(
      location.startsWith(`${disk.container.config.API_ORIGIN}/api/v1/files/private/exports/`),
    ).toBe(true);
    const file = await fetch(location);
    expect(file.status).toBe(200);
    expect(file.headers.get('content-type')).toBe('application/zip');
    expect(file.headers.get('content-disposition')).toMatch(
      /^attachment; filename="ayoungvest-data-\d{4}-\d{2}-\d{2}\.zip"$/,
    );
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()));
    expect(strFromU8(zip['files/profile-photo.webp']!)).toBe('PHOTO');
    expect(Object.keys(zip)).toEqual(expect.arrayContaining(['data.json', 'README.txt']));
  });
});
