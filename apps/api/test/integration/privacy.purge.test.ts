import { randomUUID } from 'node:crypto';

import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { startJobWorkers } from '../../src/jobs/runner.js';
import { Argon2PasswordHasher } from '../../src/modules/identity/infrastructure/argon2.hasher.js';
import { registerEraser } from '../../src/modules/privacy/index.js';
import { accountPurgeService } from '../../src/modules/privacy/index.js';
import { newId } from '../../src/shared/domain/ids.js';
import { buildTestApp } from '../helpers/app.js';
import { createVerifiedUser, signInAs } from '../helpers/auth.js';
import { truncateAll } from '../helpers/db.js';

// PP1.12-S03c (PRF-08; A-4, D-525, D-535, D-537): the 15-minute sweep sends the reminder 48 hours
// before the purge with a fresh cancel link, purges on time (solo project deleted, shared project
// passed on and its new owner told), sends the final email to the address read before the account
// was emptied, and resumes a purge that failed part-way.
const { app, container, clock, mailer } = buildTestApp({ queuePrefix: `av:test:${randomUUID()}` });
const { prisma } = container;
const PASSWORD = 'correct horse battery';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let passwordHash: string;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const sweep = () => accountPurgeService(container).sweep();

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
const linkIn = (text: string, path: string) =>
  new RegExp(`${path}\\?token=([A-Za-z0-9_-]{43})`).exec(text)?.[1] ?? '';

async function project(ownerId: string, admins: string[], title: string) {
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
          ...admins.map((userId) => ({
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

/** A member who has asked for deletion and confirmed it (through the API). */
async function scheduled(displayName = 'Abebe') {
  const user = await createVerifiedUser(container, { passwordHash, displayName });
  const client = await signInAs(app, container, user);
  await client.agent
    .post('/api/v1/auth/reauthenticate')
    .set('X-CSRF-Token', client.csrf)
    .send({ password: PASSWORD })
    .expect(204);
  const before = mailer.sent.length;
  await client.agent
    .post('/api/v1/me/account/delete-request')
    .set('X-CSRF-Token', client.csrf)
    .send({})
    .expect(202);
  await settle(before + 1);
  const token = linkIn(mailer.sent.at(-1)!.text, 'delete-confirm');
  await request(app).post('/api/v1/account/delete-confirm').send({ token }).expect(200);
  await settle(before + 2);
  return { user, emailed: linkIn(mailer.sent.at(-1)!.text, 'delete-cancel') };
}
const cancel = (token: string) =>
  request(app).post('/api/v1/account/delete-cancel').send({ token });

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

describe('[PRF-08] the deletion sweep', () => {
  it('sends one reminder 48 hours before, with a cancel link that replaces the earlier one', async () => {
    const { user, emailed } = await scheduled();
    expect(await sweep()).toEqual({ reminded: 0, purged: 0 });
    clock.advance(5 * DAY + HOUR); // 47 hours left
    expect(await sweep()).toEqual({ reminded: 1, purged: 0 });
    expect(await sweep()).toEqual({ reminded: 0, purged: 0 });
    await settle(3);
    const reminder = mailer.sent[2]!;
    expect(reminder.subject).toMatch(/^Reminder: your AyoungVest account will be deleted on /);
    expect(reminder.to).toBe(user.email);
    expect((await cancel(emailed).expect(400)).body.error.code).toBe('CANCEL_LINK_INVALID');
    await cancel(linkIn(reminder.text, 'delete-cancel')).expect(204);
    clock.advance(3 * DAY);
    expect(await sweep()).toEqual({ reminded: 0, purged: 0 }); // cancelled: nothing to purge
  });

  it('purges on time: solo project gone, shared project passed on and its new owner told', async () => {
    const b = await createVerifiedUser(container, { displayName: 'Bontu' });
    const { user } = await scheduled();
    const solo = await project(user.id, [], 'Solo Lab');
    const shared = await project(user.id, [b.id], 'Team Farm');
    clock.advance(7 * DAY);
    expect(await sweep()).toEqual({ reminded: 0, purged: 1 });

    expect(await prisma.accountDeletion.findFirstOrThrow()).toMatchObject({
      status: 'purged',
      cancelTokenHash: null,
    });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
      status: 'deleted',
      email: `deleted+${user.id}@invalid`,
    });
    expect(await prisma.profile.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.project.count({ where: { id: solo } })).toBe(0);
    expect((await prisma.project.findUniqueOrThrow({ where: { id: shared } })).ownerId).toBe(b.id);
    expect(await prisma.auditEvent.count({ where: { action: 'account.deletion.purge' } })).toBe(1);

    await settle(3);
    const final = mailer.sent.find((m) => m.subject === 'Your AyoungVest account has been deleted');
    expect(final?.to).toBe(user.email); // the address read before the account was emptied
    const notice = await prisma.notification.findFirst({
      where: { userId: b.id, type: 'project.ownership_inherited' },
    });
    expect(notice).toMatchObject({ targetType: 'project', targetId: shared });
    expect(await sweep()).toEqual({ reminded: 0, purged: 0 });
  });

  it('resumes a purge that failed part-way, without running finished steps again', async () => {
    const { user } = await scheduled();
    let failures = 1;
    let runs = 0;
    registerEraser('test-flaky', {
      models: [],
      order: 55,
      plan: async () => ({ module: 'test-flaky', deleted: {}, kept: {} }),
      erase: async () => {
        runs += 1;
        if (failures > 0) {
          failures -= 1;
          throw new Error('simulated failure');
        }
      },
    });
    clock.advance(7 * DAY);
    await expect(sweep()).rejects.toThrow('simulated failure');
    const half = await prisma.accountDeletion.findFirstOrThrow();
    expect(half.status).toBe('scheduled');
    expect(half.purgedModules).toEqual([
      'projects',
      'content',
      'network',
      'notifications',
      'search',
    ]);
    expect(await prisma.profile.count({ where: { userId: user.id } })).toBe(1); // not reached yet

    expect(await sweep()).toEqual({ reminded: 0, purged: 1 });
    const done = await prisma.accountDeletion.findFirstOrThrow();
    expect(done.status).toBe('purged');
    expect(done.purgedModules).toEqual([
      'projects',
      'content',
      'network',
      'notifications',
      'search',
      'test-flaky',
      'profiles',
      'opportunities',
      'admin',
      'moderation',
      'privacy',
      'identity',
    ]);
    expect(runs).toBe(2);
    registerEraser('test-flaky', {
      models: [],
      order: 55,
      plan: async () => ({ module: 'test-flaky', deleted: {}, kept: {} }),
      erase: async () => {},
    });
  });
});
