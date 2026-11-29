import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobWorkers } from '../../src/jobs/runner.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.12-S03a (PRF-08, LEG-01; D-c, D-d, D-535): the preview, the request after re-authentication
// and the email confirmation, end to end through the outbox and the email worker (fake mailer).
const { app, container, clock, mailer } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
type Client = Awaited<ReturnType<typeof signInAs>>;
const PASSWORD = 'correct horse battery';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let passwordHash: string;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until the outbox is empty and `emails` have been sent. */
async function settle(emails: number) {
  const start = Date.now();
  while (
    (await prisma.outboxEvent.count({ where: { dispatchedAt: null } })) > 0 ||
    mailer.sent.length < emails
  ) {
    if (Date.now() - start > 8_000) throw new Error(`timed out; sent=${mailer.sent.length}`);
    await sleep(25);
  }
}

async function member(displayName: string) {
  const user = await createVerifiedUser(container, { passwordHash, displayName });
  await prisma.consent.create({
    data: {
      id: newId(),
      userId: user.id,
      kind: 'data_hosting',
      documentVersion: '1',
      grantedAt: clock.now(),
    },
  });
  return { user, client: await signInAs(app, container, user) };
}
const reauth = (c: Client) =>
  c.agent
    .post('/api/v1/auth/reauthenticate')
    .set('X-CSRF-Token', c.csrf)
    .send({ password: PASSWORD })
    .expect(204);
const ask = (c: Client, body: Record<string, unknown> = {}) =>
  c.agent.post('/api/v1/me/account/delete-request').set('X-CSRF-Token', c.csrf).send(body);
const confirm = (token: string) =>
  request(app).post('/api/v1/account/delete-confirm').send({ token });
const linkIn = (text: string, path: string) =>
  new RegExp(`${path}\\?token=([A-Za-z0-9_-]{43})`).exec(text)?.[1] ?? '';

async function project(ownerId: string, team: string[], title: string) {
  const id = newId();
  await prisma.project.create({
    data: {
      id,
      ownerId,
      title,
      summary: 'A project.',
      type: 'startup',
      stage: 'idea',
      primarySector: 'agritech',
      status: 'published',
      publishedAt: clock.now(),
      lastActivityAt: clock.now(),
      createdAt: clock.now(),
      members: {
        create: [
          { userId: ownerId, permission: 'owner', joinedAt: new Date(clock.now().getTime() - 9e5) },
          ...team.map((userId) => ({
            userId,
            permission: 'admin' as const,
            joinedAt: clock.now(),
          })),
        ],
      },
    },
  });
  return id;
}

beforeAll(async () => {
  passwordHash = await new Argon2PasswordHasher().hash(PASSWORD);
  await startJobWorkers(container);
});
beforeEach(async () => {
  await truncateAll(prisma);
  for (const key of await container.redis.keys('rl*')) await container.redis.del(key);
  clock.set(new Date());
  mailer.clear();
});
afterAll(() => container.lifecycle.shutdown());

describe('[PRF-08] deletion preview and request', () => {
  it('previews solo and shared projects, the updates to choose from and the counts', async () => {
    const a = await member('Abebe');
    const b = await member('Bontu');
    const solo = await project(a.user.id, [], 'Solo Lab');
    const shared = await project(a.user.id, [b.user.id], 'Team Farm');
    await prisma.projectUpdate.create({
      data: {
        id: newId(),
        projectId: shared,
        authorId: a.user.id,
        body: 'Harvest news',
        createdAt: clock.now(),
      },
    });
    const res = await a.client.agent.get('/api/v1/me/account/deletion-preview').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.data).toMatchObject({
      graceDays: 7,
      soloProjects: [{ id: solo, title: 'Solo Lab' }],
      sharedProjects: [
        { id: shared, title: 'Team Farm', outcome: { kind: 'transfer', newOwnerName: 'Bontu' } },
      ],
      updates: [{ projectTitle: 'Team Farm', excerpt: 'Harvest news' }],
      underReview: false,
    });
    expect(res.body.data.modules.map((m: { module: string }) => m.module)).toContain('identity');
    await request(app).get('/api/v1/me/account/deletion-preview').expect(401);
  });

  it('needs the password again; the newest request replaces an unconfirmed one', async () => {
    const a = await member('Abebe');
    expect((await ask(a.client).expect(403)).body.error.code).toBe('REAUTH_REQUIRED');
    await reauth(a.client);
    await ask(a.client).expect(202);
    await settle(1);
    const first = linkIn(mailer.sent[0]!.text, 'delete-confirm');
    expect(mailer.sent[0]!.subject).toBe('Confirm deleting your AyoungVest account');
    expect(mailer.sent[0]!.text).toContain('deleted for good 7 days later');
    await ask(a.client, { deleteAllUpdates: true }).expect(202);
    await settle(2);
    const second = linkIn(mailer.sent[1]!.text, 'delete-confirm');
    expect(await prisma.accountDeletion.findMany({ orderBy: { requestedAt: 'asc' } })).toEqual([
      expect.objectContaining({ status: 'cancelled' }),
      expect.objectContaining({ status: 'requested' }),
    ]);
    expect((await confirm(first).expect(400)).body.error.code).toBe('DELETION_LINK_INVALID');
    await confirm(second).expect(200);
    expect(await prisma.auditEvent.count({ where: { action: 'account.deletion.request' } })).toBe(
      2,
    );
  });

  it('stores the chosen shared-project updates, only the person’s own', async () => {
    const a = await member('Abebe');
    const b = await member('Bontu');
    const shared = await project(b.user.id, [a.user.id], 'Team Farm');
    const mine = [newId(), newId()];
    for (const id of mine) {
      await prisma.projectUpdate.create({
        data: { id, projectId: shared, authorId: a.user.id, body: 'x', createdAt: clock.now() },
      });
    }
    await reauth(a.client);
    await ask(a.client, { deleteUpdateIds: [mine[0], 'someone-elses'] }).expect(202);
    expect((await prisma.accountDeletion.findFirstOrThrow()).selection).toEqual([mine[0]]);
  });
});

describe('[PRF-08] confirming by email', () => {
  it('hides the account at once, ends sessions, withdraws data hosting, schedules the purge', async () => {
    const a = await member('Abebe');
    const b = await member('Bontu');
    const postId = newId();
    await prisma.post.create({
      data: {
        id: postId,
        authorId: a.user.id,
        body: 'Hi',
        category: 'progress',
        createdAt: clock.now(),
      },
    });
    await reauth(a.client);
    await ask(a.client).expect(202);
    await settle(1);
    const token = linkIn(mailer.sent[0]!.text, 'delete-confirm');

    const res = await confirm(token).expect(200);
    const purgeAfter = new Date(clock.now().getTime() + 7 * DAY).toISOString();
    expect(res.body.data).toEqual({ purgeAfter });

    expect((await prisma.user.findUniqueOrThrow({ where: { id: a.user.id } })).status).toBe(
      'pending_deletion',
    );
    await a.client.agent.get('/api/v1/notifications').expect(401); // signed out everywhere
    await b.client.agent.get(`/api/v1/profiles/${a.user.id}`).expect(404);
    expect(await prisma.post.findUniqueOrThrow({ where: { id: postId } })).toMatchObject({
      moderationStatus: 'hidden',
      hiddenBy: 'account_deletion',
    });
    expect(
      (await prisma.consent.findFirstOrThrow({ where: { userId: a.user.id } })).withdrawnAt,
    ).not.toBeNull();
    const deletion = await prisma.accountDeletion.findFirstOrThrow();
    expect(deletion).toMatchObject({ status: 'scheduled', purgeAfter: new Date(purgeAfter) });
    expect(deletion.cancelTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(await prisma.auditEvent.count({ where: { action: 'account.deletion.confirm' } })).toBe(
      1,
    );

    await settle(2);
    const scheduled = mailer.sent[1]!;
    expect(scheduled.subject).toMatch(/^Your AyoungVest account will be deleted on /);
    expect(linkIn(scheduled.text, 'delete-cancel')).toHaveLength(43);
    // The search document of the profile goes with the hidden profile.
    expect(await prisma.searchDocument.count({ where: { entityId: a.user.id } })).toBe(0);
  });

  it('refuses a used, unknown or expired link', async () => {
    const a = await member('Abebe');
    await reauth(a.client);
    await ask(a.client).expect(202);
    await settle(1);
    const token = linkIn(mailer.sent[0]!.text, 'delete-confirm');
    clock.advance(25 * HOUR);
    expect((await confirm(token).expect(410)).body.error.code).toBe('TOKEN_EXPIRED');
    expect((await confirm('x'.repeat(43)).expect(400)).body.error.code).toBe(
      'DELETION_LINK_INVALID',
    );
    await confirm('short').expect(422);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: a.user.id } })).status).toBe(
      'active',
    );
  });

  it('a link works once', async () => {
    const a = await member('Abebe');
    await reauth(a.client);
    await ask(a.client).expect(202);
    await settle(1);
    const token = linkIn(mailer.sent[0]!.text, 'delete-confirm');
    await confirm(token).expect(200);
    expect((await confirm(token).expect(400)).body.error.code).toBe('DELETION_LINK_INVALID');
  });
});

// PP1.12-S03b (D-537): cancelling by the emailed link or from the sign-in answer.
describe('[PRF-08] cancelling a scheduled deletion', () => {
  const cancel = (token: string) =>
    request(app).post('/api/v1/account/delete-cancel').send({ token });
  const signIn = (email: string, password = PASSWORD) =>
    request(app)
      .post('/api/v1/auth/sign-in')
      .set('X-Forwarded-For', '203.0.113.60')
      .send({ email, password });

  /** A member whose deletion is confirmed; returns the emailed cancel token and a post. */
  async function scheduled() {
    const a = await member('Abebe');
    const postId = newId();
    const heldId = newId();
    await prisma.post.createMany({
      data: [
        {
          id: postId,
          authorId: a.user.id,
          body: 'Hi',
          category: 'progress',
          createdAt: clock.now(),
        },
        // Hidden earlier by a restriction: cancelling the deletion must not show it.
        {
          id: heldId,
          authorId: a.user.id,
          body: 'Held',
          category: 'progress',
          createdAt: clock.now(),
          moderationStatus: 'hidden',
          hiddenBy: 'account_restriction',
        },
      ],
    });
    await reauth(a.client);
    await ask(a.client).expect(202);
    await settle(1);
    await confirm(linkIn(mailer.sent[0]!.text, 'delete-confirm')).expect(200);
    await settle(2);
    return { ...a, postId, heldId, emailed: linkIn(mailer.sent[1]!.text, 'delete-cancel') };
  }

  it('the emailed link restores the account and only what the deletion hid', async () => {
    const a = await scheduled();
    await cancel(a.emailed).expect(204);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: a.user.id } })).status).toBe(
      'active',
    );
    expect(await prisma.post.findUniqueOrThrow({ where: { id: a.postId } })).toMatchObject({
      moderationStatus: 'visible',
      hiddenBy: null,
    });
    expect(await prisma.post.findUniqueOrThrow({ where: { id: a.heldId } })).toMatchObject({
      hiddenBy: 'account_restriction',
    });
    expect(await prisma.accountDeletion.findFirstOrThrow()).toMatchObject({
      status: 'cancelled',
      cancelTokenHash: null,
    });
    // A fresh data-hosting consent with a new timestamp, the withdrawn one kept as history.
    const consents = await prisma.consent.findMany({
      where: { userId: a.user.id, kind: 'data_hosting' },
      orderBy: { grantedAt: 'asc' },
    });
    expect(consents).toHaveLength(2);
    expect(consents[0]!.withdrawnAt).not.toBeNull();
    expect(consents[1]!.withdrawnAt).toBeNull();
    expect(await prisma.auditEvent.count({ where: { action: 'account.deletion.cancel' } })).toBe(1);
    await settle(3);
    expect(mailer.sent[2]!.subject).toBe('Your AyoungVest account will not be deleted');
    await signIn(a.user.email).expect(200);
    expect((await cancel(a.emailed).expect(400)).body.error.code).toBe('CANCEL_LINK_INVALID');
  });

  it('sign-in says so only after the correct password, with a cancel token; the newest wins', async () => {
    const a = await scheduled();
    expect((await signIn(a.user.email, 'wrong password!').expect(401)).body.error.code).toBe(
      'INVALID_CREDENTIALS',
    );
    const res = await signIn(a.user.email).expect(403);
    expect(res.body.error.code).toBe('ACCOUNT_DELETION_SCHEDULED');
    const { purgeAfter, cancelToken } = res.body.error.details as {
      purgeAfter: string;
      cancelToken: string;
    };
    expect(new Date(purgeAfter).getTime()).toBe(clock.now().getTime() + 7 * DAY);
    expect(res.headers['set-cookie']).toBeUndefined(); // no session
    // The emailed link was replaced by the newer one.
    expect((await cancel(a.emailed).expect(400)).body.error.code).toBe('CANCEL_LINK_INVALID');
    await cancel(cancelToken).expect(204);
    await signIn(a.user.email).expect(200);
  });
});
