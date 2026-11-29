import { randomUUID } from 'node:crypto';

import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobWorkers } from '../../src/jobs/runner.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.12-S04a (PRF-09; SRS §5.3; D-540): asking for a data export after re-authentication (one at a
// time, one a day), the job building the ZIP (data.json with every section, CSV tables, README),
// the ready email, the owner-only download through a short-lived link, the audit and the log.
const { app, container, clock, mailer } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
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

beforeAll(async () => {
  passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
  await startJobWorkers(container);
});
beforeEach(async () => {
  await truncateAll(prisma);
  clock.set(new Date());
  mailer.clear();
});
afterAll(() => container.lifecycle.shutdown());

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
    expect(link.headers.location).toContain('X-Amz-Expires=300');
    const zip = unzipSync(
      new Uint8Array(await (await fetch(link.headers.location!)).arrayBuffer()),
    );
    expect(Object.keys(zip)).toEqual(
      expect.arrayContaining(['data.json', 'README.txt', 'csv/consents.csv', 'csv/posts.csv']),
    );
    const data = JSON.parse(strFromU8(zip['data.json']!)) as { sections: Record<string, unknown> };
    expect(Object.keys(data.sections).sort()).toEqual([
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
    const email = mailer.sent.find((m) => m.subject === 'Your AyoungVest data export is ready');
    expect(email?.text).toContain('/settings/data-export');
  });

  it('one export at a time, one a day; it expires after 7 days', async () => {
    const a = await member('Abebe');
    await reauth(a.client);
    const first = await ask(a.client).expect(202);
    await ready(first.body.data.id);
    expect((await ask(a.client).expect(409)).body.error.code).toBe('EXPORT_ACTIVE');

    await prisma.dataExport.update({
      where: { id: first.body.data.id },
      data: { status: 'failed' },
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
