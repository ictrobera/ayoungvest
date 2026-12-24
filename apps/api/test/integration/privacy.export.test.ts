import { randomUUID } from 'node:crypto';

import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobs } from '../../src/jobs/runner.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { dataExportService, registerExporter } from '../../src/modules/privacy/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';
import { buildDiskTestApp, linkSecondsLeft } from '../helpers/disk-storage.js';

// PP1.12-S04a (PRF-09; SRS §5.3; D-540): asking for a data export after re-authentication (one at a
// time, one a day), the job building the ZIP (data.json with every section, CSV tables, README),
// the ready email, the owner-only download through a short-lived link, the audit and the log.
const { app, container, clock, mailer, close } = await buildDiskTestApp({
  jobScope: `test-${randomUUID()}`,
});
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
const PASSWORD = 'correct horse battery';
const DAY = 86_400_000;
let passwordHash: string;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function member(displayName: string) {
  const user = await createVerifiedUser(container, { passwordHash, displayName });
  return { user, client: await signInAs(app, container, user) };
}
const reauth = (c: Client) =>
  c.agent
    .post('/api/v1/auth/reauthenticate')
    .set('X-CSRF-Token', c.csrf)
    .send({ password: PASSWORD })
    .expect(204);
const ask = (c: Client) =>
  c.agent.post('/api/v1/me/data-exports').set('X-CSRF-Token', c.csrf).send({});

async function ready(exportId: string) {
  const start = Date.now();
  for (;;) {
    const row = await prisma.dataExport.findUniqueOrThrow({ where: { id: exportId } });
    if (row.status === 'ready' || row.status === 'failed') return row;
    if (Date.now() - start > 10_000) throw new Error(`export still ${row.status}`);
    await sleep(50);
  }
}

/** Emails go out in their own job, after the export's status has changed: wait for one (D-697). */
async function sentEmail(subjectStart: string) {
  const start = Date.now();
  for (;;) {
    const email = mailer.sent.find((m) => m.subject.startsWith(subjectStart));
    if (email) return email;
    if (Date.now() - start > 8_000) throw new Error(`no "${subjectStart}" email`);
    await sleep(25);
  }
}

beforeAll(async () => {
  passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
  startJobs(container);
});
beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date());
  mailer.clear();
});
afterAll(() => close());

describe('[PRF-09] data export', () => {
  it('builds a ZIP with every section, CSV tables and a README; only the owner downloads it', async () => {
    const a = await member('Abebe');
    const b = await member('Bontu');
    await prisma.consent.create({
      data: {
        id: newId(),
        userId: a.user.id,
        kind: 'terms',
        documentVersion: '1',
        grantedAt: clock.now(),
      },
    });
    await prisma.post.create({
      data: {
        id: newId(),
        authorId: a.user.id,
        body: 'Field day =SUM(A1)',
        category: 'progress',
        createdAt: clock.now(),
      },
    });

    expect((await ask(a.client).expect(403)).body.error.code).toBe('REAUTH_REQUIRED');
    await reauth(a.client);
    const res = await ask(a.client).expect(202);
    expect(res.body.data).toMatchObject({ status: 'queued' });
    const exportId = res.body.data.id as string;
    expect(await prisma.dataSubjectRequest.findFirstOrThrow()).toMatchObject({
      userId: a.user.id,
      type: 'access',
    });

    const row = await ready(exportId);
    expect(row.status).toBe('ready');
    expect(row.expiresAt!.getTime() - row.readyAt!.getTime()).toBe(7 * DAY);
    expect((await prisma.dataSubjectRequest.findFirstOrThrow()).status).toBe('completed');

    const list = await a.client.agent.get('/api/v1/me/data-exports').expect(200);
    expect(list.headers['cache-control']).toBe('no-store');
    expect(list.body.data).toEqual([expect.objectContaining({ id: exportId, status: 'ready' })]);

    // Someone else can't download it; the owner gets a short-lived signed link.
    await b.client.agent.get(`/api/v1/me/data-exports/${exportId}/download`).expect(404);
    const link = await a.client.agent
      .get(`/api/v1/me/data-exports/${exportId}/download`)
      .expect(302);
    expect(linkSecondsLeft(link.headers.location!)).toBeGreaterThan(290);
    expect(linkSecondsLeft(link.headers.location!)).toBeLessThanOrEqual(300);
    const file = await fetch(link.headers.location!);
    // A download with the export's name (R1-F3, D-604).
    expect(file.headers.get('content-disposition')).toMatch(
      /^attachment; filename="ayoungvest-data-\d{4}-\d{2}-\d{2}\.zip"$/,
    );
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()));
    expect(Object.keys(zip)).toEqual(
      expect.arrayContaining(['data.json', 'README.txt', 'csv/consents.csv', 'csv/posts.csv']),
    );
    const data = JSON.parse(strFromU8(zip['data.json']!)) as { sections: Record<string, unknown> };
    expect(Object.keys(data.sections).sort()).toEqual([
      'admin',
      'content',
      'identity',
      'moderation',
      'network',
      'notifications',
      'opportunities',
      'privacy',
      'profiles',
      'projects',
      'search',
    ]);
    expect(strFromU8(zip['csv/posts.csv']!)).toContain('Field day =SUM(A1)');
    expect(strFromU8(zip['README.txt']!)).toContain('csv/posts.csv');
    expect(JSON.stringify(data)).not.toContain(b.user.email);

    expect(await prisma.dataExportDownload.count({ where: { exportId } })).toBe(1);
    expect(
      await prisma.auditEvent.count({
        where: { action: { in: ['privacy.export.request', 'privacy.export.download'] } },
      }),
    ).toBe(2);
    const email = await sentEmail('Your AyoungVest data export is ready');
    expect(email.subject).toBe('Your AyoungVest data export is ready');
    expect(email.text).toContain('/settings/data-export');
  });

  it('one export at a time, one a day; it expires after 7 days', async () => {
    const a = await member('Abebe');
    await reauth(a.client);
    const first = await ask(a.client).expect(202);
    await ready(first.body.data.id);
    expect((await ask(a.client).expect(409)).body.error.code).toBe('EXPORT_ACTIVE');

    // An expired export (not a failed one, D-542) still counts toward the one-a-day wait.
    await prisma.dataExport.update({
      where: { id: first.body.data.id },
      data: { status: 'expired' },
    });
    const cooldown = await ask(a.client).expect(429);
    expect(cooldown.body.error.code).toBe('EXPORT_COOLDOWN');

    await prisma.dataExport.update({
      where: { id: first.body.data.id },
      data: { status: 'ready' },
    });
    clock.advance(8 * DAY);
    const signedIn = await signInAs(app, container, a.user);
    const list = await signedIn.agent.get('/api/v1/me/data-exports').expect(200);
    expect(list.body.data[0]).toMatchObject({ status: 'expired' });
    await signedIn.agent.get(`/api/v1/me/data-exports/${first.body.data.id}/download`).expect(404);
    await reauth(signedIn);
    await ask(signedIn).expect(202);
  });
});

// PP1.12-S04b (D-542): the person's media in the ZIP, a failure after the last attempt (emailed, and
// no wait to ask again), and the nightly deletion of expired files.
describe('[PRF-09] data export media, failures and expiry', () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  async function readAll(source: AsyncIterable<Uint8Array> | null) {
    if (!source) return null;
    const chunks: Uint8Array[] = [];
    for await (const chunk of source) chunks.push(chunk);
    return Buffer.concat(chunks).toString('utf8');
  }

  it('streams the profile photo and post images into files/', async () => {
    const a = await member('Abebe');
    const avatarKey = `avatars/${newId()}.webp`;
    await container.storage.put({
      bucket: 'public',
      key: avatarKey,
      body: bytes('PHOTO'),
      contentType: 'image/webp',
    });
    await prisma.profile.update({ where: { userId: a.user.id }, data: { avatarKey } });
    const postId = newId();
    const imageKey = `posts/${postId}.webp`;
    await container.storage.put({
      bucket: 'private',
      key: imageKey,
      body: bytes('IMAGE'),
      contentType: 'image/webp',
    });
    await prisma.post.create({
      data: {
        id: postId,
        authorId: a.user.id,
        body: 'With a picture',
        category: 'progress',
        createdAt: clock.now(),
        media: {
          create: {
            id: newId(),
            uploaderId: a.user.id,
            storageKey: imageKey,
            width: 1,
            height: 1,
            createdAt: clock.now(),
          },
        },
      },
    });
    // One more file that no longer exists in storage is simply left out.
    await prisma.post.create({
      data: {
        id: newId(),
        authorId: a.user.id,
        body: 'Lost picture',
        category: 'progress',
        createdAt: clock.now(),
        media: {
          create: {
            id: newId(),
            uploaderId: a.user.id,
            storageKey: `posts/${newId()}.webp`,
            width: 1,
            height: 1,
            createdAt: clock.now(),
          },
        },
      },
    });
    await reauth(a.client);
    const exportId = (await ask(a.client).expect(202)).body.data.id as string;
    expect((await ready(exportId)).status).toBe('ready');
    const link = await a.client.agent
      .get(`/api/v1/me/data-exports/${exportId}/download`)
      .expect(302);
    const zip = unzipSync(
      new Uint8Array(await (await fetch(link.headers.location!)).arrayBuffer()),
    );
    expect(strFromU8(zip['files/profile-photo.webp']!)).toBe('PHOTO');
    expect(strFromU8(zip[`files/posts/${postId}/1.webp`]!)).toBe('IMAGE');
    expect(Object.keys(zip).filter((n) => n.startsWith('files/'))).toHaveLength(2);
    expect(strFromU8(zip['README.txt']!)).toContain(`files/posts/${postId}/1.webp`);
  });

  it('deletes the files of expired exports at night; the row stays as expired', async () => {
    const a = await member('Abebe');
    await reauth(a.client);
    const exportId = (await ask(a.client).expect(202)).body.data.id as string;
    await ready(exportId);
    const key = `exports/${exportId}.zip`;
    expect(
      await readAll(await container.storage.getStream({ bucket: 'private', key })),
    ).not.toBeNull();
    const exports = dataExportService(container);
    expect(await exports.expireOld()).toBe(0);
    clock.advance(7 * DAY + 1);
    expect(await exports.expireOld()).toBe(1);
    expect(await container.storage.getStream({ bucket: 'private', key })).toBeNull();
    expect(await prisma.dataExport.findUniqueOrThrow({ where: { id: exportId } })).toMatchObject({
      status: 'expired',
      storageKey: null,
    });
  });

  it('fails only after the last attempt, emails the person, and lets them ask again at once', async () => {
    const a = await member('Abebe');
    const id = newId();
    await prisma.dataExport.create({ data: { id, userId: a.user.id, requestedAt: clock.now() } });
    registerExporter({
      module: 'test-broken',
      export: () => Promise.reject(new Error('simulated export failure')),
    });
    const exports = dataExportService(container);
    await expect(exports.build(id, 1)).rejects.toThrow('simulated export failure');
    expect((await prisma.dataExport.findUniqueOrThrow({ where: { id } })).status).toBe('running');
    await expect(exports.build(id, 3)).rejects.toThrow('simulated export failure');
    expect((await prisma.dataExport.findUniqueOrThrow({ where: { id } })).status).toBe('failed');
    registerExporter({
      module: 'test-broken',
      export: async () => ({ json: {}, csv: [], files: [] }),
    });
    await sentEmail("We couldn't prepare");
    await reauth(a.client);
    await ask(a.client).expect(202); // no 24-hour wait after a failure
  });
});
